// "Mesa": red-rock country -- the Colorado Plateau in spirit, Monument Valley and the San Rafael
// Swell, with the Sonoran and Mojave deserts' cacti borrowed for the flats. A railway across red
// flats of sage and rabbitbrush, joshua trees and saguaros, with buttes, mesas and spires standing
// up out of them: flat caps, banded walls (rust, ochre, cream, streaked with dark desert varnish),
// soft beds weathered back into slopes between the cliffs and talus skirts at their feet.
//
// Structure: one pure layout of WORLD x and distance, cached per world seed (world()) and read by
// every band:
//   - the ground: shared terrain rolled gently, cut by dry washes (washAt: pale rippled sand
//     floors, cut banks drawn as their own strip with a pale lip, mesquite on the banks and the
//     few wildflowers mostly beside them), crossed now and then by a dirt road (roadD) that bends
//     away and by two-track wheel ruts running out to nowhere (trackIn); the soil rust red or pale
//     pink sand by region, with dark crust in small patches, slickrock pavement with joints where
//     the rock comes through, pebbles and cobbles of the region's rock, tufts of dry bunchgrass;
//   - by the line, a right-of-way fence (posts and four strands of wire, FENCE_D out);
//   - low shelves and ledges of the region's beds out on the flats (shelves: their tops drawn,
//     blocks fallen off their edges at the foot), and loose boulders;
//   - a regional rock column (strataOf: alternating hard and soft beds at absolute heights, so
//     every landform in a region shows the same layer cake at the same heights);
//   - landforms, each a world thing (makeForm / drawForm): mid buttes, mesas and spires 300 m to
//     3 km out, far ones and a rim of long mesas to 13 km, and near hoodoos (one to three, each
//     its own: thin hard beds jutting over soft ones, leaning and wandering, capped or broken off),
//     fins and boulder piles within 300 m;
//   - upright plants (plantsIn), places (placeIn: windmill and stock tank, water tower, roadside
//     motel, filling station, ranch house, corral, pickup on the road, horses and a rider), hawks
//     (hawks), each a layer of world cells of its own.
// People, animals and what they build are drawn larger than life (BIG: 1.3x to 2.4x) and stand
// 45 to 160 m out. Only the ground fill and the small scrub use the chunk's own rng; everything
// that crosses a chunk border is placed and sized from world hashes.
//
// Landforms are drawn as their own surface, never by the ground fill (which gives a cliff almost no
// samples): rows of flat splats lying in the face, narrow along the outline and long down the fall
// line, each row inside one bed so the bands stay sharp. Their pitch comes from the band's density
// (formPitch), so the count scales with the budget, and the band caps the landform pass at about
// 0.7 of its count: drawForms counts each chunk's forms in a dry run and opens up the pitch until
// they fit, a form taking the largest need of the chunks it lies across, so it is one sharpness
// throughout and is never cut off part way (the cap drawn, the talus not, the sky under it). The crest is a thin row of its own hung below the cap edge: a clean flat
// skyline with no comb. Cliffs break into facets turned each a little its own way (the jointing of
// a sandstone wall), so they light facet by facet. Far rock leans to a dark violet on top of the
// engine haze (leaning pale turned the far mesas into white slabs).
//
// Light: no light of its own beyond the facets; golden hour and night are the engine's grade. At
// night the land is a fifth as bright: what stays readable is lit -- the motel's rooms, walkway
// lamps and neon sign, the filling station's canopy and price sign, ranch windows, the pickup's
// headlights, and pools of light they throw on the ground.
//
// The beat (deserts: beatGain 1.5, beatKinds [] so nothing swells by kind): rock never moves.
// Joshua trees, mesquite, sage and the water tower are grove groups 0 and 2; saguaros, yuccas and
// rabbitbrush (yellow bloom) groups 1 and 3 (gPair: neighbours of one kind alternate by world hash,
// never lit together); wildflower patches and the far sage speckle are chorus groups; the motel, station
// and ranch house take chorus groups (lit windows cannot hop); bunchgrass tufts chorus 4 to 7; horses, cattle, riders and people
// FLASH and never change size; the pickup is STILL, dust VAPOUR, windmill blades SPIN_FAST, hawks
// soar (FLIGHT.SOAR).
//
// Surreal dials (all 0 at level 0, so level 0 shows none of this):
//   scale     saguaros of impossible height by the line; a needle of rock far too tall for its base
//   topology  a butte floating off its base, a rough root hanging under it and its talus left on
//             the ground; an arch far too thin to stand
//   logic     the same spire again and again, in a row at one distance along the line
import { hashInts, makeRng, noise1, noise2, fbm2 } from '../rng.js';
import { makeTerrain } from '../terrain.js';
import {
  KIND, MOVE, makeOut, worldSeed, cellsAround, fillGround, wires, detail, facetRock, strut, blade, grove, chorus,
  flightCell, flyBody, flyWing, FLIGHT, jitter, mul3, mix3, shade, smooth, clamp, lerp, quatYaw, quatXTo, norm3, Q_ID, SUN,
} from './kit.js';

const PAL = {
  ground: [0.6, 0.4, 0.28],        // red soil: also the backdrop below the horizon
  foliage: [0.3, 0.36, 0.2],
  scrub: [0.46, 0.48, 0.38],
  rock: [0.6, 0.38, 0.26],
  ballast: [0.44, 0.4, 0.36],
};

// Colours. Natural surfaces stay <= 0.8 per channel.
const C = {
  soil: [0.66, 0.43, 0.29],
  soilDeep: [0.56, 0.32, 0.22],
  soilPale: [0.76, 0.62, 0.48],
  pavement: [0.4, 0.28, 0.21],
  washSand: [0.79, 0.69, 0.55],
  washRipple: [0.68, 0.56, 0.44],
  pinkSand: [0.76, 0.54, 0.42],
  crust: [0.3, 0.24, 0.2],
  slick: [0.8, 0.66, 0.53],
  slickDeep: [0.72, 0.52, 0.4],
  bankFace: [0.5, 0.33, 0.24],
  grass: [0.7, 0.62, 0.42],
  grassDry: [0.58, 0.5, 0.36],
  ballast: [0.44, 0.4, 0.36],
  road: [0.74, 0.6, 0.46],
  rut: [0.5, 0.36, 0.26],
  varnish: [0.17, 0.11, 0.09],
  talus: [0.7, 0.52, 0.4],
  sage: [[0.47, 0.5, 0.41], [0.42, 0.46, 0.38], [0.53, 0.55, 0.45], [0.4, 0.42, 0.33]],
  rabbit: [0.46, 0.47, 0.32],
  bloom: [0.7, 0.6, 0.3],
  mesquite: [0.32, 0.36, 0.22],
  stone: [0.42, 0.3, 0.24],
};
// The rock column. Hard beds stand as cliffs; soft beds weather back to slopes between them.
const HARD = [[0.79, 0.68, 0.52], [0.77, 0.53, 0.38], [0.66, 0.34, 0.21], [0.75, 0.55, 0.3], [0.58, 0.28, 0.19], [0.8, 0.74, 0.62], [0.7, 0.42, 0.26]];
const SOFT = [[0.52, 0.3, 0.23], [0.52, 0.43, 0.45], [0.64, 0.47, 0.36], [0.43, 0.26, 0.21], [0.68, 0.45, 0.33], [0.58, 0.36, 0.3]];
// The colour far rock leans to, on top of the engine's haze: darker and cooler than the rock, since
// the haze itself brightens it toward the pale horizon (leaning pale too turned far mesas to white
// slabs).
const AER = [0.33, 0.27, 0.35];

const dials = (ctx) => ctx.dials || {};
const hourOf = (ctx) => (ctx.hour != null ? ((ctx.hour % 24) + 24) % 24 : 12);
const lightsOn = (ctx) => { const h = hourOf(ctx); return h >= 19.3 || h < 6.4; };

// ---------------------------------------------------------------------------------------------
// Small helpers (as saltflat.js and dunes.js)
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
// Thickness of a limb, pole or wire at distance d: never much under a pixel at 1080p.
const limb = (r, d) => Math.max(r, 0.0007 * d);
// A shaped splat: an ellipsoid with radius a along (ux, uy, uz), b and c across it.
function ell(out, x, y, z, a, b, c, ux, uy, uz, col, kind, o = 1) {
  const ul = Math.hypot(ux, uy, uz) || 1;
  const q = Math.abs(uy / ul) > 0.98 ? quatBasis(ux / ul, uy / ul, uz / ul, 1, 0, 0) : quatBasis(ux / ul, uy / ul, uz / ul, 0, 1, 0);
  out(x, y, z, a, b, c, col[0], col[1], col[2], o, q[0], q[1], q[2], q[3], kind);
}
// An `out` that tags every splat with a motion class, unless the splat brings its own; ground
// splats (shadows, ruts) are never tagged: the land does not answer the beat. Cached per out.
const moveOuts = new WeakMap();
function withMove(out, move) {
  if (!move) return out;
  let M = moveOuts.get(out);
  if (!M) { M = new Map(); moveOuts.set(out, M); }
  let m = M.get(move);
  if (m) return m;
  m = (x, y, z, sx, sy, sz, r, g, b, o = 1, qx = 0, qy = 0, qz = 0, qw = 1, kind = KIND.OTHER, mv = 0) => out(x, y, z, sx, sy, sz, r, g, b, o, qx, qy, qz, qw, kind, mv || (kind === KIND.GROUND ? 0 : move));
  m.q = (x, y, z, sx, sy, sz, c, o, q, k) => m(x, y, z, sx, sy, sz, c[0], c[1], c[2], o, q ? q[0] : 0, q ? q[1] : 0, q ? q[2] : 0, q ? q[3] : 1, k);
  m.due = out.due; m.left = out.left; m.density = out.density; m.detailK = out.detailK; m.ctx = out.ctx; m.mag = out.mag;
  Object.defineProperty(m, 'n', { get: () => out.n });
  Object.defineProperty(m, 'limit', { get: () => out.limit, set: (v) => { out.limit = v; } });
  M.set(move, m);
  return m;
}
// An `out` that magnifies whatever is drawn through it by k about (ax, ay, az): a prop written in
// life-size metres comes out larger than life with its proportions kept (as dunes.js).
function magOut(out, ax, ay, az, k, move = 0) {
  const m = (x, y, z, sx, sy, sz, r, g, b, o = 1, qx = 0, qy = 0, qz = 0, qw = 1, kind = KIND.OTHER, mv = 0) =>
    out(ax + (x - ax) * k, ay + (y - ay) * k, az + (z - az) * k, sx * k, sy * k, sz * k, r, g, b, o, qx, qy, qz, qw, kind, mv || (kind === KIND.GROUND ? 0 : move));
  m.q = (x, y, z, sx, sy, sz, c, o, q, kind) => m(x, y, z, sx, sy, sz, c[0], c[1], c[2], o, q ? q[0] : 0, q ? q[1] : 0, q ? q[2] : 0, q ? q[3] : 1, kind);
  m.due = out.due; m.left = out.left; m.density = out.density; m.detailK = out.detailK / k; m.ctx = out.ctx;
  m.mag = (out.mag || 1) * k;
  Object.defineProperty(m, 'n', { get: () => out.n });
  Object.defineProperty(m, 'limit', { get: () => out.limit, set: (v) => { out.limit = v; } });
  return m;
}
// The beat in turns. Each thing takes its group from its world position, so a thing on a chunk
// border answers alike in both chunks. gPair(base): one of base and base + 2 (never lit together),
// so neighbours of one kind alternate. gChorus: one of the eight chorus groups.
const bh = (salt, wx, d) => hashInts(salt, Math.round(wx * 2), Math.round(d * 2));
const gPair = (base, salt, wx, d) => grove(base + 2 * ((bh(salt, wx, d) >>> 7) & 1));
const gAny = (salt, wx, d) => grove((bh(salt, wx, d) >>> 7) & 3);
// How the three faces a passing train sees are lit: the west end (-x) in sun, the front a little
// less, the east end in shade (as kit house()), so a box reads as a box from either side.
function wallTone(nx, nz) { return 0.62 + 0.38 * Math.max(0, -nx) + 0.22 * Math.max(0, nz) - 0.06 * Math.max(0, nx); }
const sOf = (out, d, k = 0.9) => Math.max(0.1, detail(out, d, k));
const GLASS = [0.15, 0.17, 0.19];

// A flat rectangle: corner o, unit vectors e, f along its sides U and V metres long, splats about s
// apart (overlapping). colorAt(u, v) -> colour or null for a hole; a colour with a 4th element true
// is a light.
function* panel(out, o, e, f, U, V, s, colorAt, kind, rng, opacity = 1) {
  const nu = Math.max(1, Math.round(U / s)), nv = Math.max(1, Math.round(V / s));
  const q = quatBasis(e[0], e[1], e[2], f[0], f[1], f[2]);
  const th = Math.max(0.02, Math.min(U / nu, V / nv) * 0.15);
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = (i + 0.5 + (rng() - 0.5) * 0.2) / nu, b = (j + 0.5 + (rng() - 0.5) * 0.2) / nv;
      const c = colorAt(a * U, b * V);
      if (!c) continue;
      out(o[0] + e[0] * a * U + f[0] * b * V, o[1] + e[1] * a * U + f[1] * b * V, o[2] + e[2] * a * U + f[2] * b * V,
        (U / nu) * 0.72, (V / nv) * 0.72, th, c[0], c[1], c[2], opacity, q[0], q[1], q[2], q[3], c[3] ? KIND.LIGHT : kind);
    }
    if (out.due()) yield;
  }
}
// A closed box standing on the ground: centre of its base (x, yb, d), length L along (ex, ed), width
// Wd across, height Hh. Every face that can turn toward the line is drawn, and the top.
//   o: { top (colour, or false), colorAt(face, u, v, col) (faces: 0 near side, 1 far side, 2 back
//        end, 3 front end, 4 top) }
function* box(out, x, yb, d, ex, ed, L, Wd, Hh, col, s, kind, rng, o = {}) {
  const fx = -ed, fd = ex;
  const P = (a, b, h) => [x + ex * a + fx * b, yb + h, -(d + ed * a + fd * b)];
  const faces = [
    [P(-L / 2, -Wd / 2, 0), [ex, 0, -ed], L, [-fx, fd]],
    [P(-L / 2, Wd / 2, 0), [ex, 0, -ed], L, [fx, -fd]],
    [P(-L / 2, -Wd / 2, 0), [fx, 0, -fd], Wd, [-ex, ed]],
    [P(L / 2, -Wd / 2, 0), [fx, 0, -fd], Wd, [ex, -ed]],
  ];
  for (let k = 0; k < 4; k++) {
    const [org, e, U, nrm] = faces[k];
    if (nrm[1] < -0.35) continue;
    const cc = mul3(col, wallTone(nrm[0], nrm[1]));
    yield* panel(out, org, e, [0, 1, 0], U, Hh, s, o.colorAt ? (u, v) => o.colorAt(k, u, v, cc) : () => cc, kind, rng);
  }
  if (o.top !== false) {
    const tc = o.top || mul3(col, 1.08);
    yield* panel(out, P(-L / 2, -Wd / 2, Hh), [ex, 0, -ed], [fx, 0, -fd], L, Wd, s, o.colorAt ? (u, v) => o.colorAt(4, u, v, tc) : () => tc, kind, rng);
  }
}
// A body of revolution all the way round: radius profile rad(t), t 0..1 up its height.
function* lathe(out, x, y0, d, H, rad, col, p, rng, kind = KIND.BUILDING, ribs = false) {
  const Rm = Math.max(rad(0), rad(0.5), rad(1));
  const nh = clamp(Math.round(H / p), 3, 60), na = clamp(Math.round(2 * Math.PI * Rm / p), 8, 64);
  for (let j = 0; j < nh; j++) {
    const t = (j + 0.5) / nh, R = rad(t);
    if (R < 0.02) continue;
    const rb = ribs ? (Math.floor(t * H / 0.55) % 2 ? 0.93 : 1.04) : 1;
    for (let i = 0; i < na; i++) {
      const a = ((i + 0.5) / na - 0.5) * 2 * Math.PI;
      const c = jitter(mul3(shade(col, Math.sin(a), 0.1, Math.cos(a), 0.55, 0.55), rb), rng, 0.06);
      const arc = 2 * Math.PI * R / na;
      out(x + R * Math.sin(a), y0 + t * H, -(d - R * Math.cos(a)), Math.max(arc, 0.05) * 0.75, H / nh * 0.62, Math.max(arc, 0.05) * 0.75, c[0], c[1], c[2], 1, 0, 0, 0, 1, kind);
    }
    if (out.due()) yield;
  }
}
// A wheel seen from the side: a dark tyre disc with a paler hub, facing along (nx, nz).
function wheel(out, x, y, z, R, nx, nz, kind, tyre = [0.1, 0.09, 0.09], hub = [0.42, 0.4, 0.37]) {
  ell(out, x, y, z, R, R, R * 0.28, -nz, 0, nx, tyre, kind);
  ell(out, x + nx * R * 0.15, y, z + nz * R * 0.15, R * 0.45, R * 0.45, R * 0.12, -nz, 0, nx, hub, kind);
}
// A local frame on the ground: forward (fx, fd) in (x, distance); pz > 0 is the side away from the
// line. F(px, py, pz) -> splat-space point.
function frame(x, y0, d, fx, fd) {
  let ax = -fd, ad = fx;
  if (ad < 0) { ax = -ax; ad = -ad; }
  const F = (px, py, pz = 0) => [x + fx * px + ax * pz, y0 + py, -(d + fd * px + ad * pz)];
  F.dir = (px, py, pz = 0) => [fx * px + ax * pz, py, -(fd * px + ad * pz)];
  return F;
}

// ---------------------------------------------------------------------------------------------
// The world: terrain with dry washes cut into it, the rock column, and the slow stretches
// ---------------------------------------------------------------------------------------------
const TERRAIN = { cutting: 0.9, roll: 3.4, rollScale: 230, rise: 0.004, hills: 16, hillScale: 2400, mountains: 0, mountainScale: 9000, mountainStart: 7000 };

// The shared terrain's height without its mountain term (zero in this biome: it only costs time).
// Checked against ctx.terrain.height when the world is built; if they ever disagree, that is used.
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

const worlds = new Map();
function world(ctx) {
  const ws = worldSeed(ctx);
  let W = worlds.get(ws);
  if (W) return W;
  let base = ctx.terrain.height;
  if (ctx.seed != null && ctx.terrain.shape && !ctx.terrain.shape.mountains) {
    const fast = makeBase(ctx.seed, ctx.terrain.shape);
    const r = makeRng(hashInts(ws, 77));
    let same = true;
    for (let k = 0; k < 24 && same; k++) {
      const x = (r() - 0.5) * 2e5, d = 2.5 + 14000 * Math.pow(r(), 2);
      if (Math.abs(fast(x, d) - ctx.terrain.height(x, d)) > 1e-9) same = false;
    }
    if (same) base = fast;
  }
  W = { ws, base, kc: new Map(), shelves: new Map(), tracks: new Map(), washes: new Map(), strata: new Map(), mid: new Map(), far: new Map(), rim: new Map(), near: new Map(), places: new Map(), roads: new Map(), plants: new Map(), hawks: new Map() };
  W.H = (wx, d) => base(wx, d) - washAt(W, wx, d).cut;
  W.terr = { height: W.H, stretch: ctx.terrain.stretch, shape: ctx.terrain.shape };
  worlds.set(ws, W);
  if (worlds.size > 6) worlds.delete(worlds.keys().next().value);
  return W;
}
// A copy of ctx standing on this biome's ground (the washes): every kit call gets this one.
function local(ctx) { const W = world(ctx); return [{ ...ctx, terrain: W.terr }, W]; }
const cache = (map, key, make) => { let v = map.get(key); if (v === undefined) { if (map.size > 5000) map.clear(); v = make(); map.set(key, v); } return v; };

// Stretches along the line. country: how crowded the rock is (0 open flats .. 1 a valley of
// buttes); saguaro and joshua: cactus country, the one or the other or neither.
function country(W, wx) { return 0.2 + 0.8 * smooth(0.28, 0.7, noise1(wx / 6500, W.ws + 51)); }
function saguaroLand(W, wx) { return smooth(0.5, 0.66, noise1(wx / 4200, W.ws + 61)); }
function joshuaLand(W, wx) { return smooth(0.52, 0.68, noise1(wx / 4700, W.ws + 62)) * (1 - saguaroLand(W, wx)); }

// --- Dry washes: sandy channels crossing the land, a world cell of WC metres each, under the line
// on a culvert (they start 12 m out). Each wanders as it runs away from the line and widens.
const WC = 1300;
function washIn(W, i) {
  return cache(W.washes, i, () => {
    const r = makeRng(hashInts(W.ws, 2201, i));
    if (r() > 0.55) return null;
    return { x0: (i + 0.2 + 0.6 * r()) * WC, slope: (r() - 0.5) * 0.3, amp: 15 + 25 * r(), mL: 140 + 200 * r(), salt: hashInts(W.ws, 2202, i) & 0xffff, w0: 5 + 6 * r(), depth: 1.2 + 1.1 * r() };
  });
}
const washX = (w, d) => w.x0 + w.slope * d + (w.amp + 0.02 * d) * (2 * noise1(d / w.mL, w.salt) - 1);
const WA = { cut: 0, floor: 0 };
function washAt(W, wx, d) {
  WA.cut = 0; WA.floor = 0;
  if (d < 12 || d > 3100) return WA;
  const i0 = Math.floor((wx - 620) / WC), i1 = Math.floor((wx + 620) / WC);
  for (let i = i0; i <= i1; i++) {
    const w = washIn(W, i);
    if (!w) continue;
    const dx = Math.abs(wx - washX(w, d)), hw = (w.w0 + 0.012 * d) * 0.5, bw = 0.6 + hw * 0.18;
    if (dx >= hw + bw) continue;
    const fade = smooth(12, 30, d) * (1 - smooth(2600, 3100, d));
    const prof = dx < hw ? 1 : 1 - (dx - hw) / bw;
    const cut = (w.depth + 0.0005 * d) * prof * fade;
    if (cut > WA.cut) { WA.cut = cut; WA.floor = (dx < hw * 0.92 ? 1 : 0) * fade; }
  }
  return WA;
}

// --- The rock column of a region (REG metres of line): beds with absolute heights above rail
// level, alternately soft (slopes) and hard (cliffs), so the buttes and mesas of one stretch share
// their bands at the same heights and tops (a layer cake), and the next stretch has another.
const REG = 14000;
function strataOf(W, wx) {
  const ri = Math.floor(wx / REG);
  return cache(W.strata, ri, () => {
    const r = makeRng(hashInts(W.ws, 4001, ri));
    const bands = [];
    let y = -60, hard = r() < 0.5;
    const hi = Math.floor(r() * HARD.length), si = Math.floor(r() * SOFT.length);
    let k = 0;
    while (y < 1400) {
      const th = hard ? 14 + 50 * r() * r() + 16 * r() : 7 + 22 * r();
      const pal = hard ? HARD : SOFT;
      const base = pal[((hard ? hi : si) + k * 3 + Math.floor(r() * 2)) % pal.length];
      bands.push({ y0: y, y1: y + th, hard, c: jitter(base, r, 0.05), cot: 0.75 + 0.8 * r(), varn: hard ? 0.35 + 0.65 * r() : 0, bedS: 3 + 7 * r() });
      y += th; hard = !hard; k++;
    }
    return bands;
  });
}

// ---------------------------------------------------------------------------------------------
// Landforms: mesas, buttes, spires, fins and hoodoos, all one solid
// ---------------------------------------------------------------------------------------------
// A landform is a world thing: a footprint (a superellipse rx by rd with a few lobes) extruded up
// through the rock column, its profile walking down from a flat cap: hard beds stand near vertical,
// soft beds weather back as slopes (cot), and the foot is a talus apron running out over the ground.
// It is drawn as its own surface, never by the ground fill (which gives a cliff almost no samples):
// rows of flat splats lying in the face, narrow along the outline and long down the fall line,
// overlapping both ways; each row lies in one bed only, so the bands keep sharp edges. Only the
// faces the window sees over a pass are drawn (outward normal nd < 0.84 |nx|). The cap's edge is a
// thin row of its own hung below the crest by its visible half height, so the skyline is a clean
// flat line, and the face rows start beneath it (no stroke stands over the crest: no comb).
// Spires and hoodoos neck in at the soft beds, so the beds above overhang: the underside of every
// overhang is drawn (seen from below it would otherwise be a hole onto the sky).
//   F (built by makeForm): { wx, d, rx, rd, pe, rough, seed, type, T (cap), gC (ground at centre),
//     base, segs [{ yT, yB, oT, oB, band, talus }], rings [{ y, oIn, oOut, band }], ext, pK, nCap,
//     aerial, lift, kind, move }
// Splat counts depend only on F, the band's density and its pK and nCap: never on chunk borders,
// so a landform cut by a border is drawn identically by both chunks and the halves meet.
const VIS = (nx, nd) => nd < 0.84 * Math.abs(nx) + 0.06;

function makeForm(W, o) {
  // o: { wx, d, rx, rd, h, type, seed, pe, rough, apron (fraction), snap, bands (own), neck, cap }
  const F = { ...o };
  F.pe = o.pe || 2.6; F.rough = o.rough != null ? o.rough : 0.1;
  const H = W.H;
  F.gC = H(F.wx, F.d);
  const bands = o.bands || strataOf(W, F.wx);
  // the cap: the top of a hard bed near the wanted height (a layer cake), else the wanted height
  let T = F.gC + F.h;
  if (o.snap !== false) {
    let best = null, bd = 1e9;
    for (const b of bands) if (b.hard && b.y1 > F.gC + F.h * 0.55 && b.y1 < F.gC + F.h * 1.5) { const e = Math.abs(b.y1 - T); if (e < bd) { bd = e; best = b; } }
    if (best) T = best.y1;
  }
  F.T = T;
  const hRel = T - F.gC;
  const apronTop = F.gC + clamp(hRel * (o.apron != null ? o.apron : 0.22), 1, 60);
  F.base = Math.min(F.gC, H(F.wx - F.rx, F.d), H(F.wx + F.rx, F.d), H(F.wx, F.d - F.rd), H(F.wx, F.d + F.rd)) - 1.5 - 0.004 * F.d;
  const segs = [], rings = [];
  const rMin = Math.min(F.rx, F.rd);
  const slim = F.type === 'spire' || F.type === 'hoodoo';
  const neck = slim ? (o.neck != null ? o.neck : 0.16) * rMin : 0;
  const taper = slim ? (o.taper != null ? o.taper : 0.18) * rMin : 0;
  let oo = 0;
  for (let i = bands.length - 1; i >= 0; i--) {
    const b = bands[i];
    if (b.y0 >= T) continue;
    if (b.y1 <= apronTop) break;
    const yT = Math.min(b.y1, T), yB = Math.max(b.y0, apronTop);
    let oT, oB;
    if (slim) {
      const tp = (y) => taper * (T - y) / Math.max(1, T - apronTop);
      if (!b.hard && yT - yB > 2.2) {
        // a soft bed weathers to a waist: in to the bed's middle, out again to the bed below
        const yM = (yT + yB) * 0.5, prev = segs[segs.length - 1];
        const o0 = prev ? Math.min(prev.oB, tp(yT)) : tp(yT);
        if (prev && prev.oB > o0 + 0.05) rings.push({ y: yT, oIn: o0, oOut: prev.oB, band: prev.band });
        segs.push({ yT, yB: yM, oT: o0, oB: tp(yM) - neck, band: b, talus: false });
        segs.push({ yT: yM, yB, oT: tp(yM) - neck, oB: tp(yB), band: b, talus: false });
        oo = tp(yB);
        continue;
      }
      // a thin soft bed is simply cut back (a notch under the hard bed above)
      const inset = b.hard ? (yT === T && o.cap ? o.cap * rMin : 0) : -neck * 0.7;
      oT = tp(yT) + inset; oB = tp(yB) + inset;
    } else if (b.hard) { oT = oo; oB = oo + 0.04 * (yT - yB); }
    else { oT = oo; oB = oo + (yT - yB) * b.cot * (o.cotK || 1); }
    const prev = segs[segs.length - 1];
    if (prev && prev.oB > oT + 0.05) rings.push({ y: yT, oIn: oT, oOut: prev.oB, band: prev.band });
    segs.push({ yT, yB, oT, oB, band: b, talus: false });
    oo = oB;
  }
  if (!segs.length) { const b = bands.find((bb) => bb.y1 > F.gC) || bands[0]; segs.push({ yT: T, yB: apronTop, oT: 0, oB: 0, band: b, talus: false }); oo = 0; }
  const last = segs[segs.length - 1];
  const tc = o.talusCot || 1.5;
  segs.push({ yT: apronTop, yB: F.base, oT: oo, oB: oo + (apronTop - F.base) * tc, band: last.band, talus: true });
  F.segs = segs; F.rings = rings;
  F.oFoot = oo + (apronTop - F.base) * tc;
  // a hoodoo's column wanders and leans: each bed boundary sits a little off the one below, the
  // whole leaning one way (the footprint stays where it is at the apron)
  if (o.wobble) {
    const rw = makeRng(hashInts(F.seed, 917));
    const ys = [apronTop], sx = [0], sd = [0];
    const lean = (rw() - 0.5) * 2 * o.lean, la = rw() * 6.283;
    let wx = 0, wd = 0;
    for (let i = segs.length - 2; i >= 0; i--) {
      const yT = segs[i].yT;
      wx += (rw() - 0.5) * o.wobble * rMin; wd += (rw() - 0.5) * o.wobble * rMin * 0.6;
      const up = yT - apronTop;
      ys.push(yT); sx.push(wx + lean * up * Math.cos(la)); sd.push(wd + lean * up * Math.sin(la) * 0.5);
    }
    const out2 = [0, 0];
    F.shift = (y) => {
      if (y <= ys[0]) { out2[0] = 0; out2[1] = 0; return out2; }
      for (let i = 1; i < ys.length; i++) if (y <= ys[i] + 1e-6) {
        const t = (y - ys[i - 1]) / Math.max(1e-6, ys[i] - ys[i - 1]);
        out2[0] = sx[i - 1] + (sx[i] - sx[i - 1]) * t; out2[1] = sd[i - 1] + (sd[i] - sd[i - 1]) * t; return out2;
      }
      out2[0] = sx[sx.length - 1]; out2[1] = sd[sd.length - 1]; return out2;
    };
    const mx = Math.max(...sx.map(Math.abs)), md = Math.max(...sd.map(Math.abs));
    F.wobX = mx; F.wobD = md;
  }
  // how far the footprint reaches across the line (the lobes, then the apron)
  F.ext = Math.max(F.rx, F.rd) * 0 + F.rd * (1 + F.rough * 1.6) + F.oFoot + (F.wobD || 0);
  F.extX = F.rx * (1 + F.rough * 1.6) + F.oFoot + (F.wobX || 0);
  return F;
}

// The footprint: K points round a superellipse with lobes (periodic harmonics), their outward
// normals and the arc length to each. Cached per form (it is asked for by every chunk it crosses).
const outlines = new Map();
function outlineOf(F) {
  let L = outlines.get(F);
  if (L) return L;
  const r = makeRng(hashInts(F.seed, 911));
  const K = F.rx + F.rd > 600 ? 128 : F.rx + F.rd > 60 ? 80 : 40;
  const harm = [];
  for (let m = 2; m <= 13; m++) harm.push([m, F.rough * (0.95 / (m - 1)) * (0.25 + 0.75 * r()), r() * 6.283]);
  const bx = new Float64Array(K), bd = new Float64Array(K), nx = new Float64Array(K), nd = new Float64Array(K), s0 = new Float64Array(K + 1);
  const pe = F.pe;
  for (let k = 0; k < K; k++) {
    const th = (k / K) * 2 * Math.PI, c = Math.cos(th), s = Math.sin(th);
    let rr = Math.pow(Math.pow(Math.abs(c) / F.rx, pe) + Math.pow(Math.abs(s) / F.rd, pe), -1 / pe);
    let kk = 1;
    for (const [m, a, ph] of harm) kk += a * Math.cos(m * th + ph);
    rr *= Math.max(0.55, kk);
    bx[k] = F.wx + rr * c; bd[k] = F.d + rr * s;
  }
  for (let k = 0; k < K; k++) {
    const a = (k + K - 1) % K, b = (k + 1) % K;
    let tx = bx[b] - bx[a], td = bd[b] - bd[a];
    const tl = Math.hypot(tx, td) || 1; tx /= tl; td /= tl;
    let ux = td, ud = -tx;
    if (ux * (bx[k] - F.wx) + ud * (bd[k] - F.d) < 0) { ux = -ux; ud = -ud; }
    nx[k] = ux; nd[k] = ud;
  }
  for (let k = 0; k < K; k++) s0[k + 1] = s0[k] + Math.hypot(bx[(k + 1) % K] - bx[k], bd[(k + 1) % K] - bd[k]);
  L = { K, bx, bd, nx, nd, s0, perim: s0[K] };
  outlines.set(F, L);
  if (outlines.size > 400) outlines.delete(outlines.keys().next().value);
  return L;
}
// Splats a form would take at this density (the same sum drawForm makes), for budgeting.
function formPitch(F, out) {
  const L = outlineOf(F), dens = out.density;
  let area = 0;
  for (const s of F.segs) area += Math.hypot(s.yT - s.yB, s.oB - s.oT) * (L.perim + Math.PI * (s.oT + s.oB)) * 0.6;
  const p = Math.max(F.pK * F.d / Math.sqrt(dens), Math.sqrt(area / Math.max(40, F.nCap * dens)));
  return p * (out.pitchK || 1);
}
// Draw a chunk's landforms whole: if at their pitch they would not fit in what is left of the
// allowance, every one is drawn coarser, rather than the last rows (the talus) being cut off at
// the allowance and leaving the sky showing under a mesa's cliffs.
// Draw a chunk's landforms whole and each at one sharpness throughout. A chunk's need (kChunk: how
// much the pitch of its forms must open up for them to fit its allowance, from a dry run) depends
// only on the world and the band's count, and a form takes the largest need of all the chunks it
// lies across: so every chunk that draws a piece of a form draws it at the same pitch, and no chunk
// runs out part way (which once left the talus undrawn and the sky under a mesa's cliffs).
function kChunk(ctx, out, W, listFor, i, room) {
  const key = ctx.layer + ':' + i + ':' + Math.round(ctx.count);
  return cache(W.kc, key, () => {
    const c = { ...ctx, x0: i * ctx.length };
    const list = listFor(c);
    if (!list.length) return 1;
    const count = (k) => {
      let n = 0;
      const L = c.length;
      const dry = (x) => { if (x >= 0 && x < L) n++; return true; };
      Object.assign(dry, { density: out.density, detailK: out.detailK, ctx: out.ctx, n: 0, limit: Infinity, pitchK: k, due: () => false, left: () => Infinity });
      for (const F of list) { const g = drawForm(c, dry, F); while (!g.next().done); }
      return n;
    };
    let k = 1;
    for (let it = 0; it < 3; it++) { const n = count(k); if (n <= room) break; k *= Math.sqrt(n / room) * 1.02; }
    return k;
  });
}
function* drawForms(ctx, out, W, listFor, limit) {
  const list = listFor(ctx).sort((a, b) => a.d - b.d);
  const room = limit * 0.98, len = ctx.length;
  out.limit = limit;
  for (const F of list) {
    let k = 1;
    for (let i = Math.floor((F.wx - F.extX) / len); i <= Math.floor((F.wx + F.extX) / len); i++) k = Math.max(k, kChunk(ctx, out, W, listFor, i, room));
    out.pitchK = k;
    yield* drawForm(ctx, out, F);
  }
  out.pitchK = 1;
}

function* drawForm(ctx, out, F) {
  const L = outlineOf(F), K = L.K;
  const rng = makeRng(hashInts(F.seed, 913));
  const p = formPitch(F, out);
  const visPerim = L.perim * 0.6;
  const pu = Math.min(p * 0.75, visPerim / 8), pv0 = p * 1.2;
  const kind = F.kind != null ? F.kind : KIND.ROCK;
  const o2 = F.move ? withMove(out, F.move) : out;
  const x0 = ctx.x0, lift = F.lift || 0;
  const aer = F.aerial || 0;
  const salt = F.seed & 0xffff;
  const rMean = (F.rx + F.rd) * 0.5;
  const streakS = Math.max(pu * 2.2, Math.min(9, rMean * 0.05)), jointS = Math.max(pu * 3, Math.min(30, rMean * 0.12)), runS = Math.max(pu * 2, 4);
  // the cliffs break into vertical facets, each a flat face turned a little its own way, so they
  // catch the sun or fall into shade facet by facet (the jointing of a sandstone wall)
  const facetS = Math.max(pu * 3, Math.min(40, rMean * 0.1));
  const ox = new Float64Array(K), od = new Float64Array(K);
  // one row of the surface at height y, offset oo, slope (Hs, dO) over slant sl, rowLen long
  const row = function* (y, oo, rowLen, seg, rel, Hs, dO, sl, isCrest, endK = 0.72) {
    const sh = F.shift ? F.shift(y) : ZERO2;
    for (let k = 0; k < K; k++) { ox[k] = L.bx[k] + oo * L.nx[k] + sh[0]; od[k] = L.bd[k] + oo * L.nd[k] + sh[1]; }
    let carry = pu * (0.3 + 0.4 * rng());
    const b = seg.band;
    const sv = isCrest ? pv0 * 0.3 : rowLen * endK;
    const yc = isCrest ? y - 1.5 * sv : y;
    for (let k = 0; k < K; k++) {
      const k2 = (k + 1) % K;
      let nxm = L.nx[k] + L.nx[k2], ndm = L.nd[k] + L.nd[k2];
      const nl = Math.hypot(nxm, ndm) || 1; nxm /= nl; ndm /= nl;
      const ax = ox[k], ad = od[k];
      let tx = ox[k2] - ax, td = od[k2] - ad;
      const len = Math.hypot(tx, td);
      if (!VIS(nxm, ndm) || len < 1e-6) { carry = pu * 0.5; continue; }
      tx /= len; td /= len;
      // splat space: tangent (tx, 0, -td); up the slope (-nx dO, Hs, nd dO) / sl
      const hz = Hs / sl, vy = Hs / sl, vxk = -dO / sl;
      const ux = nxm * vxk, uz = -ndm * vxk;
      const q = quatBasis(tx, 0, -td, ux, vy, uz);
      // the outward normal, splat space, for the light
      const n3x = nxm * hz, n3y = dO / sl, n3z = -ndm * hz;
      const faceted = b.hard && !seg.talus;
      // sub-beds: a hard bed is a stack of thinner beds of slightly different tone (only where
      // each is at least two rows tall, or it would only flicker)
      const bedS = b.bedS || 6;
      const beds = faceted && bedS > 2.2 * rowLen;
      while (carry < len) {
        const t = carry / len;
        const px = ax + tx * carry + (rng() - 0.5) * pu * 0.2, pd = ad + td * carry;
        const u = L.s0[k] + (L.s0[k + 1] - L.s0[k]) * t;
        let c = b.c;
        let mx = n3x, mz = n3z;
        if (faceted) {
          const fa = u / facetS + 0.5 * noise1(y / (facetS * 2.5), salt + 9);
          const dl = 1.1 * (noise1(Math.floor(fa) * 7.31 + 0.5, salt + 10) - 0.5);
          const cs = Math.cos(dl), sn = Math.sin(dl);
          mx = n3x * cs - n3z * sn; mz = n3x * sn + n3z * cs;
        }
        let lt = 0.5 + 0.5 * Math.max(0, -mx) + 0.24 * Math.max(0, mz) - 0.12 * Math.max(0, mx) + 0.22 * Math.max(0, n3y);
        if (n3y < 0) lt *= 1 + 1.1 * n3y;                               // an undercut, turned down into shade
        if (seg.talus) {
          const fan = noise1(u / Math.max(runS * 3, 10), salt + 5);
          c = mix3(C.talus, b.c, 0.35 + 0.4 * fan);
          // gullies running down the apron
          c = mul3(c, (0.86 + 0.18 * rel) * (0.82 + 0.3 * noise1(u / Math.max(runS * 1.2, 3), salt + 6)));
        } else if (b.hard) {
          if (beds) c = mul3(c, 0.92 + 0.16 * noise1(Math.floor((y - b.y0) / bedS) * 3.7 + 0.5, salt + 11));
          const sv2 = noise1(u / streakS, salt + 1) * 0.75 + 0.25 * noise1(u / (streakS * 0.37), salt + 2);
          const v = smooth(0.52, 0.72, sv2) * (1 - 0.7 * rel) * b.varn;
          c = mix3(c, C.varnish, v * 0.62);
          const j = noise1(u / jointS, salt + 3);
          if (j < 0.2) c = mul3(c, 0.74 + j);                          // joints and alcoves in shade
          if (F.jointy && Math.abs(((u / 1.7 + 0.6 * noise1(u / 5, salt + 12)) % 1) - 0.5) > 0.42) c = mul3(c, 0.55);   // a ledge's open joints
          if (rel > 0.9) c = mul3(c, 0.9);                              // the bed's foot
        } else {
          const rn = noise1(u / runS + y * 0.05, salt + 4);
          c = mul3(c, 0.84 + 0.3 * rn);
          if (rel < 0.18) c = mul3(c, 0.78 + 1.2 * rel);               // shadow under the cliff above
        }
        c = mul3(c, lt * (isCrest ? 1.06 : 1) * (0.96 + 0.08 * rng()));
        if (aer) c = mix3(c, AER, aer);
        o2(px - x0, yc + lift * (seg.talus ? 0 : 1) + (isCrest ? 0 : (rng() - 0.5) * rowLen * 0.15), -pd, pu * 0.95, sv, Math.min(pu, sv) * 0.14, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], kind);
        carry += pu;
        if (out.due()) yield;
      }
      carry -= len;
    }
  };
  // the crest
  const s0g = F.segs[0];
  yield* row(F.T, s0g.oT, pv0, s0g, 0, 1, 0, 1, true);
  for (let si = 0; si < F.segs.length; si++) {
    const seg = F.segs[si];
    let yT = seg.yT, oT = seg.oT;
    const Hs0 = seg.yT - seg.yB, dO0 = seg.oB - seg.oT, sl0 = Math.hypot(Hs0, dO0);
    if (sl0 < 1e-3) continue;
    if (si === 0) { const pad = Math.min(pv0 * 0.55, sl0 * 0.5); yT -= pad * Hs0 / sl0; oT += pad * dO0 / sl0; }
    const Hs = yT - seg.yB, dO = seg.oB - oT, sl = Math.hypot(Hs, dO);
    if (sl < 1e-3) continue;
    const pv = seg.talus ? pv0 * 1.15 : pv0;
    const n = Math.max(1, Math.round(sl / pv)), rl = sl / n;
    // rows fill the bed end to end (pulling them in left seams that showed as pale lines across the
    // dark rock at night, the sky through the gaps); the end rows draw shorter strokes instead
    const padT = 0, padB = 0, span = 1;
    // depth within the bed (a soft bed with a waist is two segments but one bed)
    const bTop = seg.talus ? seg.yT : Math.min(seg.band.y1, F.T), bBot = seg.talus ? seg.yB : Math.max(seg.band.y0, seg.yB - (seg.yT - seg.yB) * (si + 1 < F.segs.length && F.segs[si + 1].band === seg.band && !F.segs[si + 1].talus ? 1 : 0));
    for (let i = 0; i < n; i++) {
      const t = (padT + (i + 0.5) / n * sl * span) / sl, y = yT - t * Hs;
      // a bed's first and last rows draw shorter strokes, which would otherwise reach past the bed's
      // ends and stand out at a ledge as whiskers (worst at small budgets, where rows are tall)
      const endK = seg.talus ? 0.8 : n === 1 ? 0.66 : i === 0 || i === n - 1 ? 0.58 : 0.95;
      yield* row(y, oT + t * dO, rl, seg, clamp((bTop - y) / Math.max(1e-3, bTop - bBot), 0, 1), Hs0, dO0, sl0, false, endK);
    }
  }
  // the undersides of overhangs: rings of flat splats facing down, in shade
  for (const g of F.rings) yield* underRing(ctx, o2, F, L, g.y + lift, g.oIn, g.oOut, g.band, pu, rng, kind, aer, F.shift ? F.shift(g.y) : ZERO2);
  // a low shelf's top, which the window looks down on
  if (F.capFill) yield* capTop(ctx, o2, F, L, p, rng, kind);
  // a floating form: its block's underside, a rough cone hanging under it
  if (lift > 0) yield* hangingRoot(ctx, o2, F, L, pu, rng, kind, aer);
}
const ZERO2 = [0, 0];
// The top of a low form (a shelf the window looks down on): rings of flat splats shrinking to the
// centre, the cap bed's colour dusted with soil, a few cracks.
function* capTop(ctx, out, F, L, p, rng, kind) {
  const pc = p * 1.5, K = L.K, rMax = Math.max(F.rx, F.rd) * 1.1;
  const nr = Math.max(1, Math.round(rMax / pc)), y = F.T - 0.04, top = F.segs[0].band.c;
  for (let j = 0; j < nr; j++) {
    const f = (j + 0.5) / nr, ring = (j + 1) / nr - 0.5 / nr;
    let carry = pc * rng();
    for (let k = 0; k < K; k++) {
      const k2 = (k + 1) % K;
      const ax = F.wx + (L.bx[k] - F.wx) * ring, ad = F.d + (L.bd[k] - F.d) * ring;
      let tx = F.wx + (L.bx[k2] - F.wx) * ring - ax, td = F.d + (L.bd[k2] - F.d) * ring - ad;
      const len = Math.hypot(tx, td);
      if (len < 1e-6) continue;
      tx /= len; td /= len;
      while (carry < len) {
        const px = ax + tx * carry, pd = ad + td * carry;
        let c = mix3(top, C.slick, 0.25 + 0.2 * noise2(px / 3, pd / 3, F.seed & 0xffff));
        if (noise1(px / 1.9 + pd / 2.7, (F.seed + 7) & 0xffff) < 0.12) c = mul3(c, 0.62);   // cracks
        c = mul3(c, 1.14 + 0.08 * rng());                                                  // the sun on it
        out(px - ctx.x0, y, -pd, pc * 0.85, pc * 0.05, pc * 0.85 * Math.max(0.5, f), c[0], c[1], c[2], 1, 0, 0, 0, 1, kind);
        carry += pc;
        if (out.due()) yield;
      }
      carry -= len;
    }
  }
}
// A flat ring between offsets oIn and oOut at height y, facing down.
function* underRing(ctx, out, F, L, y, oIn, oOut, band, pu, rng, kind, aer, sh = ZERO2) {
  // pulled in a little from the lip, so its ends do not stand out past the outline as a hoop
  oOut = oIn + (oOut - oIn) * 0.85;
  const K = L.K, n = Math.max(1, Math.round((oOut - oIn) / pu));
  for (let j = 0; j < n; j++) {
    const oo = oIn + (j + 0.5) * (oOut - oIn) / n, w = (oOut - oIn) / n;
    let carry = pu * rng();
    for (let k = 0; k < K; k++) {
      const k2 = (k + 1) % K;
      if (!VIS(L.nx[k], L.nd[k])) { carry = pu * 0.5; continue; }
      const ax = L.bx[k] + oo * L.nx[k] + sh[0], ad = L.bd[k] + oo * L.nd[k] + sh[1];
      let tx = L.bx[k2] + oo * L.nx[k2] + sh[0] - ax, td = L.bd[k2] + oo * L.nd[k2] + sh[1] - ad;
      const len = Math.hypot(tx, td);
      if (len < 1e-6) continue;
      tx /= len; td /= len;
      const q = quatBasis(tx, 0, -td, L.nx[k], 0, -L.nd[k]);
      let c = mul3(band.c, 0.6);
      if (aer) c = mix3(c, AER, aer);
      while (carry < len) {
        out(ax + tx * carry - ctx.x0, y - 0.15 * w, -(ad + td * carry), pu * 0.66, w * 0.75, 0.12 * Math.min(pu, w), c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], kind);
        carry += pu;
        if (out.due()) yield;
      }
      carry -= len;
    }
  }
}
// The rough root under a floating block: rings shrinking to a point 0.45 of its radius below.
function* hangingRoot(ctx, out, F, L, pu, rng, kind, aer) {
  const segs = F.segs, blk = segs[segs.length - 2] || segs[0];
  const yb = blk.yB + F.lift, ob = blk.oB, rMean = (F.rx + F.rd) * 0.5 + ob, drop = rMean * 0.55;
  const K = L.K, rows = Math.max(3, Math.round(drop / (pu * 1.3)));
  for (let j = 0; j < rows; j++) {
    const f = 1 - (j + 0.5) / rows, f2 = 1 - (j + 1.5) / rows;
    const y = yb - drop * (1 - f * f), y2 = yb - drop * (1 - f2 * f2);
    const P = (k, ff) => [F.wx + (L.bx[k] - F.wx + ob * L.nx[k]) * ff, F.d + (L.bd[k] - F.d + ob * L.nd[k]) * ff];
    let carry = pu * rng();
    const step = pu * Math.max(0.4, f);
    for (let k = 0; k < K; k++) {
      const k2 = (k + 1) % K;
      if (!VIS(L.nx[k], L.nd[k] - 0.2)) { carry = step * 0.5; continue; }
      const [ax, ad] = P(k, f), [bx, bd] = P(k2, f), [cx, cd] = P(k, Math.max(0, f2));
      let tx = bx - ax, td = bd - ad;
      const len = Math.hypot(tx, td);
      if (len < 1e-6) continue;
      tx /= len; td /= len;
      const vx = cx - ax, vy = y2 - y, vd = cd - ad, vl = Math.hypot(vx, vy, vd) || 1;
      const q = quatBasis(tx, 0, -td, vx / vl, vy / vl, -vd / vl);
      const rib = noise1((L.s0[k] / L.perim) * 40 + j * 0.2, F.seed & 0xffff);
      let c = mul3(mix3(blk.band.c, C.talus, 0.4), (0.5 + 0.25 * f) * (0.8 + 0.35 * rib) * (0.8 + 0.2 * Math.max(0, -L.nx[k])));
      if (aer) c = mix3(c, AER, aer);
      while (carry < len) {
        out(ax + tx * carry - ctx.x0, y, -(ad + td * carry), step * 0.75, vl * 0.75, 0.12 * step, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], kind);
        carry += step;
        if (out.due()) yield;
      }
      carry -= len;
    }
  }
}

// --- Where the landforms stand -----------------------------------------------------------------
// Each layer is world cells of its own; a form is drawn by the band its whole footprint lies in.
const MC = 650;          // mid band cells
const FCELL = 3000;      // far band cells
const RIMC = 7000;       // the far plateau rim
const NC = 300;          // near band: fins, hoodoos, boulder piles
// fit a form across the band: move it (and if need be shrink it) so its whole apron lies inside
function fit(W, o, dLo, dHi) {
  let F = makeForm(W, o);
  for (let tries = 0; tries < 3; tries++) {
    const room = (dHi - dLo) / 2;
    if (F.ext > room) { const k = room / F.ext * 0.95; o = { ...o, rx: o.rx * k, rd: o.rd * k, h: o.h * Math.sqrt(k) }; F = makeForm(W, o); continue; }
    const d = clamp(o.d, dLo + F.ext, dHi - F.ext);
    if (Math.abs(d - o.d) < 0.5) return F;
    o = { ...o, d };
    F = makeForm(W, o);
  }
  return F.ext <= (dHi - dLo) / 2 + 1 && F.d - F.ext >= dLo - 1 && F.d + F.ext <= dHi + 1 ? F : null;
}
function midForms(W, i) {
  return cache(W.mid, i, () => {
    const r = makeRng(hashInts(W.ws, 3101, i));
    const wx0 = i * MC, cty = country(W, wx0 + MC / 2);
    const list = [];
    for (let t = 0; t < 2; t++) {
      const u = r(), xx = r(), dd = r(), ty = r(), a = r(), b = r(), c = r(), e = r(), seed = Math.floor(r() * 4294967296) >>> 0;
      if (u > (t ? 0.4 : 0.8) * cty) continue;
      const wx = wx0 + xx * MC, d = 430 + 2500 * Math.pow(dd, 1.25);
      let o;
      if (ty < 0.42) o = { type: 'mesa', rx: 110 + 260 * a, rd: 60 + 120 * b, h: 55 + 120 * c, pe: 2.8 + 1.4 * e, rough: 0.08 + 0.1 * a };
      else if (ty < 0.8) o = { type: 'butte', rx: 28 + 55 * a, rd: 22 + 40 * b, h: 70 + 140 * c, pe: 2.4 + 1.2 * e, rough: 0.08 + 0.08 * b, apron: 0.3, cotK: 0.8 };
      else o = { type: 'spire', rx: 7 + 10 * a, rd: 6 + 8 * b, h: 45 + 110 * c, pe: 2.2 + 0.8 * e, rough: 0.12, apron: 0.18, snap: false };
      const F = fit(W, { ...o, wx, d, seed }, 318, 3085);
      if (F) list.push(F);
      // a butte or spire beside a big one: they come in families
      if (F && o.type !== 'spire' && r() < 0.35) {
        const s2 = Math.floor(r() * 4294967296) >>> 0, side = r() < 0.5 ? -1 : 1, sx = r(), sh = r();
        const G = fit(W, { type: 'spire', wx: wx + side * (F.extX + 30 + 120 * sx), d: F.d + (sh - 0.5) * 200, rx: 6 + 8 * sh, rd: 5 + 6 * sx, h: F.T - F.gC + (sh - 0.6) * 40, pe: 2.4, rough: 0.12, apron: 0.2, snap: false, seed: s2 }, 318, 3085);
        if (G) list.push(G);
      } else { r(); r(); r(); r(); }
    }
    for (const F of list) { F.pK = 0.0032; F.nCap = 5000; F.aerial = 0.12 * smooth(700, 3000, F.d); }
    return list;
  });
}
function farForms(W, i) {
  return cache(W.far, i, () => {
    const r = makeRng(hashInts(W.ws, 3201, i));
    const wx0 = i * FCELL, cty = country(W, wx0 + FCELL / 2);
    const list = [];
    for (let t = 0; t < 2; t++) {
      const u = r(), xx = r(), dd = r(), ty = r(), a = r(), b = r(), c = r(), e = r(), seed = Math.floor(r() * 4294967296) >>> 0;
      if (u > (t ? 0.45 : 0.8) * (0.5 + 0.5 * cty)) continue;
      const wx = wx0 + xx * FCELL, d = 3700 + 7000 * Math.pow(dd, 1.1);
      let o;
      if (ty < 0.55) o = { type: 'mesa', rx: 450 + 1500 * a, rd: 220 + 500 * b, h: 130 + 260 * c, pe: 3 + 1.5 * e, rough: 0.12 + 0.1 * a };
      else o = { type: 'butte', rx: 110 + 220 * a, rd: 80 + 160 * b, h: 160 + 260 * c, pe: 2.4 + 1.2 * e, rough: 0.1, apron: 0.3, cotK: 0.85 };
      const F = fit(W, { ...o, wx, d, seed }, 3180, 13600);
      if (F) list.push(F);
    }
    for (const F of list) { F.pK = 0.003; F.nCap = 4000; F.aerial = 0.14 + 0.24 * smooth(3000, 12000, F.d); }
    return list;
  });
}
// The plateau rim on the skyline: long, boxy, notched walls that overlap into an escarpment.
function rimForms(W, i) {
  return cache(W.rim, i, () => {
    const r = makeRng(hashInts(W.ws, 3301, i));
    const list = [];
    const u = r(), xx = r(), dd = r(), a = r(), b = r(), c = r(), seed = Math.floor(r() * 4294967296) >>> 0;
    if (u < 0.72) {
      const F = fit(W, { type: 'mesa', wx: (i + 0.5) * RIMC + (xx - 0.5) * 1500, d: 11200 + 1600 * dd, rx: 2600 + 1600 * a, rd: 500 + 300 * b, h: 260 + 330 * c, pe: 4.5, rough: 0.16, cotK: 0.9, seed }, 3180, 13600);
      if (F) { F.pK = 0.003; F.nCap = 3600; F.aerial = 0.4; list.push(F); }
    }
    return list;
  });
}
// Near band: small fins, groups of hoodoos with hard caps on soft necks, and piles of boulders.
function nearForms(W, i) {
  return cache(W.near, i, () => {
    const r = makeRng(hashInts(W.ws, 3401, i));
    const wx0 = i * NC, cty = country(W, wx0 + NC / 2);
    const u = r(), xx = r(), dd = r(), ty = r(), a = r(), b = r(), c = r(), n = r(), seed = Math.floor(r() * 4294967296) >>> 0;
    const list = [];
    if (u > 0.5 * cty) return { forms: list, rocks: [] };
    const wx = wx0 + 40 + xx * (NC - 80), d = 150 + 120 * dd;
    const rocks = [];
    if (ty < 0.45) {
      // a group of hoodoos: own thin beds, a hard cap overhanging a soft neck
      // one to three, each its own: tall and thin or squat, capped or broken off, leaning
      const m = 1 + Math.floor(n * 3);
      const rs = makeRng(seed);
      const hc = HARD[Math.floor(rs() * HARD.length)], sc = SOFT[Math.floor(rs() * SOFT.length)];
      for (let k = 0; k < m; k++) {
        const hx = wx + (rs() - 0.5) * 50, hd = d + (rs() - 0.5) * 34, h = 5 + 24 * rs() * rs() + 4 * rs(), rr = 1.3 + 3.2 * rs();
        const bands = [];
        let y = W.H(hx, hd) - 10, hard = false;
        while (y < W.H(hx, hd) + h + 20) {
          const th = hard ? 0.7 + 3.2 * rs() * rs() : 1.0 + 5.5 * rs() * rs();
          bands.push({ y0: y, y1: y + th, hard, c: jitter(hard ? (rs() < 0.6 ? hc : HARD[Math.floor(rs() * HARD.length)]) : (rs() < 0.6 ? sc : SOFT[Math.floor(rs() * SOFT.length)]), rs, 0.06), cot: 1, varn: 0.4 });
          y += th; hard = !hard;
        }
        const capped = rs() < 0.75;
        const F = fit(W, { type: 'hoodoo', wx: hx, d: hd, rx: rr, rd: rr * (0.7 + 0.5 * rs()), h, pe: 1.9 + 0.8 * rs(), rough: 0.12 + 0.12 * rs(), apron: 0.06 + 0.12 * rs(), talusCot: 0.9 + 0.5 * rs(), neck: 0.1 + 0.25 * rs(), taper: 0.1 + 0.35 * rs(), cap: capped ? 0.12 + 0.45 * rs() : 0, bands, snap: true, wobble: 0.3 + 0.4 * rs(), lean: 0.12 * rs(), seed: Math.floor(rs() * 4294967296) >>> 0 }, 40, 292);
        if (F) list.push(F);
      }
    } else if (ty < 0.8) {
      // a fin: a low wall of the region's rock
      const F = fit(W, { type: 'fin', wx, d, rx: 14 + 30 * a, rd: 5 + 8 * b, h: 10 + 18 * c, pe: 2.6, rough: 0.12, apron: 0.25, seed }, 40, 292);
      if (F) list.push(F);
    } else {
      // a pile of fallen blocks
      const rs = makeRng(seed);
      const m = 3 + Math.floor(n * 5);
      for (let k = 0; k < m; k++) rocks.push({ wx: wx + (rs() - 0.5) * 30, d: d + (rs() - 0.5) * 18, r: 1.2 + 3.5 * rs() * rs(), seed: Math.floor(rs() * 4294967296) >>> 0 });
    }
    for (const F of list) { F.pK = 0.004; F.nCap = 1800; F.aerial = 0; }
    return { forms: list, rocks };
  });
}
// Low shelves and ledges of the region's rock out on the flats: a cap bed of one of the region's hard
// beds over a slope of one of its soft beds, the top seen from above, and blocks fallen off the
// edge lying at the foot. One chance per SHC metres.
const SHC = 170;
function shelves(W, i) {
  return cache(W.shelves, i, () => {
    const r = makeRng(hashInts(W.ws, 3501, i));
    const wx0 = i * SHC, cty = country(W, wx0 + SHC / 2);
    const u = r(), xx = r(), dd = r(), a = r(), b = r(), c = r(), e = r(), seed = Math.floor(r() * 4294967296) >>> 0;
    const res = { forms: [], rocks: [] };
    if (u > 0.08 + 0.3 * cty) return res;
    // near the line and low, so the window looks down on the top: further out a shelf this low is a
    // flat smear and nothing to name
    const wx = wx0 + 20 + xx * (SHC - 40), d = 40 + 55 * dd;
    if (washAt(W, wx, d).cut > 0.2 || busy(W, wx, d)) return res;
    // the cap is one of the region's red or ochre beds (a cream one, dusted, read as a pale strip)
    const col = strataOf(W, wx), sb = col.filter((q) => !q.hard);
    let hb = col.filter((q) => q.hard && q.c[0] + q.c[1] + q.c[2] < 1.75);
    if (!hb.length) hb = [{ c: HARD[2], varn: 0.6 }];
    const gC = W.H(wx, d), h = 1.2 + 1.2 * c;
    const capT = 0.45 + 0.4 * e, hc = hb[Math.floor(a * hb.length)], scl = sb[Math.floor(b * sb.length)];
    const bands = [
      // the soft bed under the cap is undercut: it slopes back in under the lip
      { y0: gC - 20, y1: gC + h - capT, hard: false, c: scl.c, cot: -(0.35 + 0.3 * a), varn: 0 },
      { y0: gC + h - capT, y1: gC + h, hard: true, c: hc.c, cot: 1, varn: hc.varn * 0.6, bedS: 0.6 },
    ];
    const F = fit(W, { type: 'shelf', wx, d, rx: 5 + 14 * a * b + 4 * e, rd: 2.5 + 4 * b, h, pe: 2.0 + 1.2 * e, rough: 0.2 + 0.12 * c, apron: 0.06, snap: false, bands, talusCot: 0.9, seed }, 36, 110);
    if (!F) return res;
    F.pK = 0.0034; F.nCap = 1600; F.aerial = 0; F.capFill = true; F.jointy = true;
    res.forms.push(F);
    const rs = makeRng(seed + 5);
    // rubble: mostly at the two ends, where the ledge breaks down into blocks
    const nb = 6 + Math.floor(rs() * 6);
    for (let k = 0; k < nb; k++) {
      const ang = (k & 1 ? Math.PI : 0) + (rs() - 0.5) * (k < 6 ? 0.9 : 3), rr = 0.85 + 0.35 * rs();
      res.rocks.push({ wx: wx + Math.cos(ang) * (F.rx * rr + F.oFoot * rs()), d: d + Math.sin(ang) * (F.rd * rr + F.oFoot * rs()) * 0.8, r: Math.min(h * 0.7, 0.3 + 1.1 * rs() * rs()), c: hc.c, seed: Math.floor(rs() * 4294967296) >>> 0 });
    }
    return res;
  });
}
// Every form of a layer whose footprint can reach this chunk.
function* formsIn(ctx, W, cell, get, reach) {
  const a = Math.floor((ctx.x0 - reach) / cell), b = Math.floor((ctx.x0 + ctx.length + reach) / cell);
  for (let i = a; i <= b; i++) {
    const g = get(W, i);
    for (const F of (g.forms || g)) if (F.wx + F.extX > ctx.x0 - 2 && F.wx - F.extX < ctx.x0 + ctx.length + 2) yield F;
  }
}

// ---------------------------------------------------------------------------------------------
// Ground
// ---------------------------------------------------------------------------------------------
// The soil: by region rust red or pale pink sand; darker, lumpy cryptobiotic crust in patches;
// slickrock (bare sandstone pavement, pale, with dark joints and potholes) where the rock comes
// through; pale sand on the wash floors.
function soilColor(W, wx, d, rng) {
  const ws = W.ws;
  const reg = 0.75 * smooth(0.35, 0.7, noise1(wx / 5200, ws + 81));
  const big = noise2(wx / 380, d / 260, ws + 11), mid = noise2(wx / 70, d / 50, ws + 12);
  let c = mix3(mix3(C.soil, C.pinkSand, reg), C.soilDeep, smooth(0.5, 0.8, big) * (1 - 0.5 * reg) * smooth(250, 900, d));
  c = mix3(c, C.soilPale, smooth(0.52, 0.8, mid) * 0.55);
  const wa = washAt(W, wx, d);
  if (d < 900 && wa.cut < 0.1) {
    const sk = noise2(wx / 150, d / 95, ws + 83);
    if (sk > 0.64) {
      const k = smooth(0.64, 0.72, sk);
      let s = mix3(C.slick, C.slickDeep, noise2(wx / 9, d / 7, ws + 84));
      const jx = Math.abs(((wx / 7.3 + 0.8 * noise1(d / 6, ws + 85)) % 1 + 1) % 1 - 0.5), jd = Math.abs(((d / 5.1 + 0.8 * noise1(wx / 6, ws + 86)) % 1 + 1) % 1 - 0.5);
      if (d < 260 && Math.min(jx, jd) < 0.05) s = mul3(s, 0.66);
      c = mix3(c, s, k);
    } else if (d < 600) {
      // crust: patches a few metres across, lumpy (only some of the splats in a patch darken)
      // small and broken up: larger smooth patches read as the shadows of clouds
      const cr = noise2(wx / 2.2, d / 1.8, ws + 82) * (0.75 + 0.25 * noise2(wx / 30, d / 25, ws + 88));
      if (cr > 0.55 && rng() < 0.6) c = mix3(c, C.crust, smooth(0.55, 0.65, cr) * (0.2 + 0.3 * rng()));
    }
  }
  if (d < 420) { const fine = noise2(wx / 14, d / 11, ws + 13); c = mix3(c, C.pavement, smooth(0.6, 0.9, fine) * 0.16); }
  if (wa.floor > 0) c = mix3(c, mix3(C.washSand, C.washRipple, noise2(wx / 2.5, d / 6, ws + 87) * 0.6), wa.floor * 0.92);
  if (d > 2500) c = mix3(c, AER, 0.3 * smooth(2500, 12000, d));
  return jitter(c, rng, 0.07);
}

// --- Dirt roads: in stretches, a road runs along the line 55 to 140 m out and turns away at
// each end. One chance per RC metres of line.
const RC = 4800;
function roadIn(W, j) {
  return cache(W.roads, j, () => {
    const r = makeRng(hashInts(W.ws, 2401, j));
    if (r() > 0.6) return null;
    const xa = (j + 0.05 + 0.2 * r()) * RC, xb = xa + 1600 + 2400 * r();
    return { xa, xb, d0: 60 + 70 * r(), salt: hashInts(W.ws, 2402, j) & 0xffff };
  });
}
// The road's distance at world x (or -1), and how much of it is there (1 on the straight).
function roadD(W, wx) {
  for (let j = Math.floor(wx / RC) - 1; j <= Math.floor(wx / RC); j++) {
    const R = roadIn(W, j);
    if (!R || wx < R.xa - 420 || wx > R.xb + 420) continue;
    let d = R.d0 + 12 * (2 * noise1(wx / 700, R.salt) - 1);
    const e = Math.max(0, R.xa - wx, wx - R.xb);
    d += e * e / 300;
    if (d > 300) continue;
    return d;
  }
  return -1;
}
function* road(ctx, out, W, dLo, dHi) {
  const st = 0.8 / Math.min(1, Math.sqrt(out.density));
  const rng = ctx.rng;
  for (let x = st / 2; x < ctx.length; x += st) {
    const wx = ctx.x0 + x, d = roadD(W, wx);
    if (d < 0 || d < dLo || d > dHi) continue;
    const y = W.H(wx, d) + 0.04;
    for (const [o, c, w] of [[-1.2, C.rut, 0.5], [0, C.road, 0.9], [1.2, C.rut, 0.5], [-2.1, C.road, 0.6], [2.1, C.road, 0.6]]) {
      const cc = jitter(c, rng, 0.07);
      out(x, y, -(d + o), st * 0.75, 0.02, w * 0.6, cc[0], cc[1], cc[2], 1, 0, 0, 0, 1, KIND.GROUND);
    }
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// Plants
// ---------------------------------------------------------------------------------------------
const CG = { saguaro: [0.44, 0.47, 0.38], stem: [0.33, 0.38, 0.28], bloom: [0.8, 0.76, 0.58], fruit: [0.66, 0.15, 0.2], bark: [0.4, 0.34, 0.27], leaf: [0.34, 0.38, 0.22], leafLit: [0.5, 0.52, 0.32], dead: [0.5, 0.44, 0.34], yucca: [0.42, 0.5, 0.36], bell: [0.8, 0.78, 0.66] };
// One stem of a column cactus from a to b, r thick: a fat column with a lit flank and a shaded one
// and a rounded tip (as dunes.js).
function cactusStem(out, ax, ay, az, bx, by, bz, r, col, rng, kind = KIND.TREE) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz) || 1e-6;
  const ux = dx / len, uy = dy / len, uz = dz / len;
  const n = Math.max(1, Math.round(len / (r * 2.4))), hl = (len / n) * 0.72;
  const q = quatXTo(ux, uy, uz);
  const dt = SUN[0] * ux + SUN[1] * uy + SUN[2] * uz;
  let px = SUN[0] - dt * ux, py = SUN[1] - dt * uy, pz = SUN[2] - dt * uz;
  const pl = Math.hypot(px, py, pz) || 1; px /= pl; py /= pl; pz /= pl;
  const o = r * 0.5;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, cx = ax + dx * t, cy = ay + dy * t, cz = az + dz * t;
    const j = 0.94 + 0.12 * rng(), l = 1.3 * j, k = 0.58 * j;
    out(cx, cy, cz, hl, r, r, col[0] * j, col[1] * j, col[2] * j, 1, q[0], q[1], q[2], q[3], kind);
    out(cx + px * o, cy + py * o, cz + pz * o + r * 0.2, hl, r * 0.5, r * 0.5, col[0] * l, col[1] * l, col[2] * l, 1, q[0], q[1], q[2], q[3], kind);
    out(cx - px * o, cy - py * o, cz - pz * o + r * 0.5, hl, r * 0.45, r * 0.45, col[0] * k, col[1] * k, col[2] * k, 1, q[0], q[1], q[2], q[3], kind);
  }
  out(bx, by, bz, r * 0.95, r * 0.95, r * 0.95, col[0], col[1], col[2], 1, 0, 0, 0, 1, kind);
}
// A shadow on the ground, thrown right (the sun is on the left). Never answers the beat.
function shadow(out, x, y0, d, len, wid, k = 0.55) {
  out(x + len * 0.9, y0 + 0.06, -(d + 0.15), len, 0.015, wid, C.soilDeep[0] * k, C.soilDeep[1] * k, C.soilDeep[2] * k, 0.55, 0, 0, 0, 1, KIND.GROUND);
}
// One stem of a saguaro from a to b, r thick, as the window sees it: a dark core (the grooves) with
// ribs standing on the half facing the window, each a long thin splat lit by how it faces the sun,
// so the lit flank is pale and ribbed and the far flank falls into shade; the lowest part of the
// trunk is browner and darker (corky with age). Far off, the core and two flank strokes only.
function ribbedStem(out, ax, ay, az, bx, by, bz, r, col, rng, d, kind, base = -1e9, ribsN = 7) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz) || 1e-6;
  const ux = dx / len, uy = dy / len, uz = dz / len;
  // v: toward the window, square to the stem; w = u x v
  let vx = -uz * ux, vy = -uz * uy, vz = 1 - uz * uz;
  const vl = Math.hypot(vx, vy, vz) || 1; vx /= vl; vy /= vl; vz /= vl;
  const wx = uy * vz - uz * vy, wy = uz * vx - ux * vz, wz = ux * vy - uy * vx;
  const px = r * 1158 / Math.max(1, d);            // the stem's radius in pixels at 1080p
  const nR = px > 5 ? ribsN : px > 2 ? 4 : 0;
  const n = Math.max(1, Math.round(len / (r * (nR ? 1.6 : 2.4)))), hl = (len / n) * (nR ? 0.8 : 0.72);
  const qc = quatBasis(wx, wy, wz, ux, uy, uz);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, cx = ax + dx * t, cy = ay + dy * t, cz = az + dz * t;
    const low = cy < base ? 1 : 0;
    const cb = low ? mix3(col, [0.36, 0.3, 0.24], 0.55) : col;
    const j = 0.95 + 0.1 * rng();
    const core = mul3(cb, (nR ? 0.4 : 0.78) * j);
    out(cx, cy, cz, r, hl, r * 0.9, core[0], core[1], core[2], 1, qc[0], qc[1], qc[2], qc[3], kind);
    const m = nR || 2;
    for (let k = 0; k < m; k++) {
      const a = nR ? (-1.25 + 2.5 * (k + 0.5) / m) : (k ? 0.75 : -0.75);
      const ca = Math.cos(a), sa = Math.sin(a);
      const nx = ca * vx + sa * wx, ny = ca * vy + sa * wy, nz = ca * vz + sa * wz;
      const tx = -sa * vx + ca * wx, ty = -sa * vy + ca * wy, tz = -sa * vz + ca * wz;
      const lit = Math.max(0, nx * SUN[0] + ny * SUN[1] + nz * SUN[2]);
      const c = mul3(cb, (0.56 + 0.76 * lit) * j);
      const q = quatBasis(tx, ty, tz, ux, uy, uz);
      const rw = nR ? r * Math.max(0.14, 0.85 / m) : r * 0.45;
      out(cx + nx * r * 0.86, cy + ny * r * 0.86, cz + nz * r * 0.86, rw, hl, rw * 0.5, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], kind);
    }
  }
}
// A saguaro: one tall fat column, dull grey-green, and up to four arms leaving it sideways on a
// curve (out, then bending up through a quarter turn) and rising straight.
function saguaro(out, x, y0, d, H, r, kind = KIND.TREE) {
  const z = -d, R = Math.max(0.03 * H + 0.1, 0.0011 * d), col = jitter(CG.saguaro, r, 0.06);
  shadow(out, x, y0 + 0.2, d, H * 0.3, R * 1.4);
  const lean = (r() - 0.5) * 0.04;
  const base = y0 + H * (0.08 + 0.08 * r());
  const tops = [[x + lean * H, y0 + H, z, R]];
  ribbedStem(out, x, y0 - 0.2, z, x + lean * H, y0 + H - R * 0.6, z, R, col, r, d, kind, base);
  out(x + lean * H, y0 + H - R * 0.7, z, R * 0.92, R * 0.8, R * 0.92, col[0] * 0.8, col[1] * 0.8, col[2] * 0.8, 1, 0, 0, 0, 1, kind);
  const na = H < 5 ? Math.floor(r() * 2) : 1 + Math.floor(r() * 4);
  let side = r() < 0.5 ? 1 : -1;
  for (let a = 0; a < na; a++, side = -side) {
    // arms open mostly along the line, so the window sees them side on
    const az = (side > 0 ? 0 : Math.PI) + (r() - 0.5) * 0.9, ca = Math.cos(az), sa = Math.sin(az) * 0.7;
    const h0 = H * (0.32 + 0.26 * r()), ra = R * (0.66 + 0.1 * r()), bend = R * (1.6 + 1.2 * r());
    const top = Math.min(H * 0.97, h0 + bend + H * (0.15 + 0.3 * r()));
    const sx = x + lean * h0, sy = y0 + h0 - ra * 0.3;
    // the elbow: a quarter turn of radius `bend` from horizontal (a little down) to straight up
    let px = sx, py = sy, pz = z;
    const K = 4;
    for (let k = 1; k <= K; k++) {
      const th = (k / K) * Math.PI / 2;
      const qx = sx + ca * (R * 0.7 + bend * Math.sin(th)), qz = z + sa * (R * 0.7 + bend * Math.sin(th)), qy = sy + bend * (1 - Math.cos(th)) - ra * 0.25 * Math.sin(th * 2);
      ribbedStem(out, px, py, pz, qx, qy, qz, ra, col, r, d, kind, -1e9, 5);
      px = qx; py = qy; pz = qz;
    }
    ribbedStem(out, px, py, pz, px, y0 + top - ra * 0.6, pz, ra, col, r, d, kind, -1e9, 5);
    out(px, y0 + top - ra * 0.7, pz, ra * 0.92, ra * 0.8, ra * 0.92, col[0] * 0.8, col[1] * 0.8, col[2] * 0.8, 1, 0, 0, 0, 1, kind);
    tops.push([px, y0 + top, pz, ra]);
  }
  if (d < 150 && r() < 0.3) for (const [tx, ty, tz, tr] of tops) for (let k = 0; k < 3; k++) out(tx + (k - 1) * tr * 0.55, ty - tr * 0.15, tz + tr * 0.4, tr * 0.3, tr * 0.24, tr * 0.3, CG.bloom[0], CG.bloom[1], CG.bloom[2], 1, 0, 0, 0, 1, kind);
}
// A far saguaro, a few struts: a column and two arms.
function saguaroFar(out, x, y0, d, H, r) {
  const R = Math.max(0.03 * H + 0.1, 0.0008 * d), col = mul3(CG.saguaro, 0.8 + 0.15 * r()), z = -d;
  strut(out, x, y0 - 0.3, z, x, y0 + H, z, R, col, 2, 1, KIND.TREE);
  const na = Math.floor(r() * 3);
  for (let a = 0; a < na; a++) {
    const s = a ? -1 : 1, h0 = H * (0.35 + 0.2 * r()), reach = R * 3.5, top = h0 + H * (0.25 + 0.25 * r());
    strut(out, x, y0 + h0, z, x + s * reach, y0 + h0 + reach * 0.3, z, R * 0.75, col, 1, 1, KIND.TREE);
    strut(out, x + s * reach, y0 + h0 + reach * 0.2, z, x + s * reach, y0 + top, z, R * 0.75, col, 1, 1, KIND.TREE);
  }
}
// A Joshua tree: a shaggy trunk forking two or three times, each branch ending in a ball of stiff
// dark leaves with a skirt of dead grey leaves hanging below it.
function joshua(out, x, y0, d, H, r, kind = KIND.TREE) {
  const z = -d, rt = limb(0.045 * H + 0.08, d);
  shadow(out, x, y0 + 0.2, d, H * 0.35, H * 0.25);
  const trunkH = H * (0.35 + 0.15 * r());
  const lean = (r() - 0.5) * 0.25;
  const tx = x + lean * trunkH, ty = y0 + trunkH;
  strut(out, x, y0 - 0.2, z, tx, ty, z, rt, mul3(CG.bark, 0.9), 3, 1, kind);
  strut(out, x + rt * 0.4, y0, z + rt * 0.5, tx + rt * 0.3, ty, z + rt * 0.5, rt * 0.6, mul3(CG.dead, 0.8), 3, 1, kind);
  // the shaggy bark: tufts of old dead leaves down the trunk, pale and dark
  if (d < 140) for (let k = 0; k < 7; k++) {
    const t = (k + 0.5) / 7, c = mul3(k & 1 ? CG.dead : CG.bark, 0.75 + 0.35 * r());
    out(x + lean * trunkH * t + (r() - 0.5) * rt, y0 + trunkH * t, z + rt * 0.7, rt * 0.8, rt * 1.4, rt * 0.4, c[0], c[1], c[2], 1, 0, 0, 0, 1, kind);
  }
  const tips = [];
  const grow = (sx, sy, sz, len, depth, ang) => {
    const n = depth === 0 ? 2 + Math.floor(r() * 2) : r() < 0.55 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      // branches open mostly along the line, so the tree shows its shape side on
      const az = (r() < 0.5 ? 0 : Math.PI) + (r() - 0.5) * 1.2, tilt = ang + (r() - 0.3) * 0.5;
      const ex = sx + Math.cos(az) * Math.sin(tilt) * len, ez = sz + Math.sin(az) * Math.sin(tilt) * len * 0.6, ey = sy + Math.cos(tilt) * len;
      const rb = limb(rt * (0.7 - 0.15 * depth), d);
      strut(out, sx, sy, sz, ex, ey, ez, rb, CG.bark, 2, 1, kind);
      if (depth < 1 && len > 0.6) grow(ex, ey, ez, len * 0.75, depth + 1, 0.35 + 0.3 * r());
      else tips.push([ex, ey, ez, rb]);
    }
  };
  grow(tx, ty, z, H * 0.28, 0, 0.7);
  const lr = Math.max(0.28 * H / 7, 0.0011 * d);
  for (const [ex, ey, ez] of tips) {
    // the dead skirt under the ball, then the ball and a few stiff leaves catching the light
    ell(out, ex, ey - lr * 0.9, ez, lr * 0.55, lr * 0.75, lr * 0.55, 0, 1, 0, jitter(CG.dead, r, 0.08), kind);
    ell(out, ex, ey + lr * 0.25, ez, lr * 0.95, lr * 0.8, lr * 0.9, 0, 1, 0, jitter(CG.leaf, r, 0.08), kind);
    if (d < 160) for (let k = 0; k < 5; k++) {
      const a = (k / 5) * 6.283 + r(), e = 0.3 + 0.9 * r();
      const ux = Math.cos(a) * Math.cos(e), uy = Math.sin(e), uz = Math.abs(Math.sin(a)) * Math.cos(e);
      ell(out, ex + ux * lr * 0.9, ey + lr * 0.25 + uy * lr * 0.9, ez + uz * lr * 0.9, lr * 0.7, limb(lr * 0.12, d), limb(lr * 0.12, d), ux, uy, uz, CG.leafLit, kind);
    }
  }
}
// A Joshua tree past 100 m: what makes one nameable from far off is the silhouette, a short trunk
// forking into a few arms that turn upward, each ending in a spiky tuft. Thin struts held to a
// pixel or so, and each tuft a fan of four stiff strokes pointing up and out.
function joshuaFar(out, x, y0, d, H, r, kind = KIND.TREE) {
  const z = -d, rt = limb(0.05 * H + 0.08, d), ra = limb(0.035 * H + 0.05, d);
  const bark = mul3(CG.bark, 0.92), leaf = CG.leaf, lit = CG.leafLit;
  const fh = H * (0.38 + 0.14 * r()), lean = (r() - 0.5) * 0.2;
  const fx = x + lean * fh;
  strut(out, x, y0 - 0.2, z, fx, y0 + fh, z, rt, bark, 2, 1, kind);
  const na = 2 + Math.floor(r() * 3);
  const lr = Math.max(0.42 * H / 7, 0.0016 * d);
  for (let k = 0; k < na; k++) {
    // spread across the line, alternate sides, outer arms lower and wider
    const side = (k % 2 ? 1 : -1) * (0.4 + 0.6 * ((k >> 1) + r()) / Math.max(1, na / 2));
    const reach = H * (0.18 + 0.14 * r()), up = H - fh - lr * 0.8 - Math.abs(side) * H * 0.12 * r();
    const ex = fx + side * reach, ey = y0 + fh + up * (0.55 + 0.1 * r()), ez = z + (r() - 0.5) * reach * 0.5;
    strut(out, fx, y0 + fh, z, ex, ey, ez, ra, bark, 2, 1, kind);
    // the elbow: up again
    const tx = ex + side * reach * 0.15, ty = y0 + fh + up, tz = ez;
    strut(out, ex, ey, ez, tx, ty, tz, ra * 0.9, bark, 1, 1, kind);
    // the tuft: a dark heart and four stiff strokes fanning up and out
    out(tx, ty + lr * 0.15, tz, lr * 0.5, lr * 0.45, lr * 0.5, leaf[0] * 0.8, leaf[1] * 0.8, leaf[2] * 0.8, 1, 0, 0, 0, 1, kind);
    for (let j = 0; j < 4; j++) {
      const a = -1.0 + 2.0 * (j + 0.5) / 4 + (r() - 0.5) * 0.3;
      const ux = Math.sin(a), uy = Math.cos(a);
      const c = j === 1 || j === 2 ? lit : leaf;
      ell(out, tx + ux * lr * 0.55, ty + uy * lr * 0.55, tz, lr * 0.6, limb(lr * 0.1, d), limb(lr * 0.1, d), ux, uy, 0, c, kind);
    }
  }
}
// A yucca: a rosette of stiff blue-green leaves, often with a tall stalk of cream bells.
function yucca(out, x, y0, d, S, r, kind = KIND.TREE) {
  const z = -d, nL = d < 90 ? 14 : d < 180 ? 8 : 4, lw = limb(0.035 * S, d);
  shadow(out, x, y0 + 0.15, d, 0.5 * S, 0.4 * S);
  out(x, y0 + 0.2 * S, z, 0.22 * S, 0.22 * S, 0.22 * S, CG.yucca[0] * 0.6, CG.yucca[1] * 0.6, CG.yucca[2] * 0.6, 1, 0, 0, 0, 1, kind);
  for (let k = 0; k < nL; k++) {
    const a = (k / nL) * 6.283 + r() * 0.4, e = 0.35 + 1.0 * r();
    const ux = Math.cos(a) * Math.cos(e), uy = Math.sin(e), uz = Math.sin(a) * Math.cos(e) * 0.8;
    const L = S * (0.45 + 0.2 * r()), c = jitter(shade(CG.yucca, ux, uy, -uz, 0.6, 0.5), r, 0.08);
    ell(out, x + ux * L * 0.5, y0 + 0.15 * S + uy * L * 0.5, z - uz * L * 0.5, L * 0.5, lw, lw, ux, uy, -uz, c, kind);
  }
  if (r() < 0.45) {
    const sh = S * (1.4 + 0.9 * r());
    strut(out, x, y0 + 0.3 * S, z, x + 0.05 * S, y0 + sh, z, limb(0.03 * S, d), [0.42, 0.38, 0.26], 2, 1, kind);
    const nb = d < 120 ? 7 : 3;
    for (let k = 0; k < nb; k++) {
      const t = 0.62 + 0.36 * (k / nb), a = r() * 6.283;
      out(x + 0.05 * S * t + Math.cos(a) * 0.08 * S, y0 + sh * t, z + Math.sin(a) * 0.06 * S, limb(0.07 * S, d), limb(0.09 * S, d), limb(0.07 * S, d), CG.bell[0], CG.bell[1], CG.bell[2], 1, 0, 0, 0, 1, kind);
    }
  }
}
// A low bush (sagebrush, rabbitbrush, mesquite): a few rounded masses, lit on top, and a shadow.
// Near the line it is a dark base and a dome of small twiggy lumps, lit on top; far off, one or two.
function bush(out, x, y0, d, w, h, col, n, r, top = null, kind = KIND.HEDGE) {
  shadow(out, x, y0, d, w * 0.6, w * 0.4, 0.62);
  if (n > 2) { const c = mul3(col, 0.5); out(x, y0 + h * 0.28, -d, w * 0.36, h * 0.26, w * 0.3, c[0], c[1], c[2], 1, 0, 0, 0, 1, kind); }
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28, f = n > 1 ? Math.sqrt(r()) : 0, rr = f * w * 0.36;
    const up = 1 - f * f;
    const c = jitter(mul3(col, 0.74 + 0.34 * up), r, 0.1);
    const s = n > 2 ? w * 0.2 : n > 1 ? w * 0.3 : w * 0.45;
    out(x + Math.cos(a) * rr, y0 + h * (0.3 + 0.5 * up), -(d - Math.abs(Math.sin(a)) * rr * 0.6), s, Math.min(s, h * 0.3), s * 0.85, c[0], c[1], c[2], 1, 0, 0, 0, 1, kind);
  }
  if (top) {
    const m = n > 2 ? 5 : 2, ts = Math.max(w * 0.07, 0.0012 * (-0 + 1) * 0 + 0.05);
    for (let i = 0; i < m; i++) { const a = r() * 6.28, rr = Math.sqrt(r()) * w * 0.32; out(x + Math.cos(a) * rr, y0 + h * (0.78 + 0.18 * r()), -(d - Math.abs(Math.sin(a)) * rr * 0.6 - w * 0.05), ts * 1.3, ts, ts, top[0], top[1], top[2], 1, 0, 0, 0, 1, kind); }
  }
}

// The upright plants of one world cell of PLC metres: a pure function of the world seed.
//   [{ type: 'saguaro' | 'joshua' | 'yucca', x (world), d, h, seed }]
const PLC = 40;
function plantsIn(W, i) {
  return cache(W.plants, i, () => {
    const r = makeRng(hashInts(W.ws, 1201, i)), wx0 = i * PLC;
    const sg = saguaroLand(W, wx0), jt = joshuaLand(W, wx0);
    const L = [];
    for (let k = 0; k < 6; k++) {
      const u = r(), wx = wx0 + r() * PLC, dr = r(), tr = r(), sz = r(), seed = Math.floor(r() * 4294967296) >>> 0;
      // the last candidate stands beside the line, in the trackside band: rare
      const close = k === 5;
      const d = close ? 12 + 15 * dr : 34 + 1050 * Math.pow(dr, 2.2);
      let type = null;
      const pS = sg * (close ? 0.06 : 0.42), pJ = jt * (close ? 0.06 : 0.36), pY = (close ? 0.12 : 0.22) * (0.4 + 0.6 * (1 - sg));
      if (u < pS) type = 'saguaro'; else if (u < pS + pJ) type = 'joshua'; else if (u < pS + pJ + pY && d < 300) type = 'yucca';
      if (!type) continue;
      if (washAt(W, wx, d).floor > 0.2 || busy(W, wx, d)) continue;
      const far = 1 + d / 600;
      const h = (type === 'saguaro' ? 6 + 6.5 * sz : type === 'joshua' ? 4 + 5 * sz : 1.2 + 0.9 * sz) * (d < 300 ? far : 1.4);
      L.push({ type, x: wx, d, h, seed });
    }
    return L;
  });
}

// Wildflowers and small scrub of one band: chunk-local (each one small and inside the chunk).
// globemallow, brittlebush, lupine, paintbrush, evening primrose: muted, as in a dry year
const FLOWERS = [[0.72, 0.46, 0.3], [0.72, 0.64, 0.34], [0.5, 0.42, 0.58], [0.64, 0.32, 0.26], [0.74, 0.7, 0.62]];
// How near a wash (x, d) is: 1 on its banks, 0 25 m off.
function wetness(W, wx, d) {
  let m = 0;
  for (const o of [0, -12, 12, -24, 24]) { const wa = washAt(W, wx + o, d); if (wa.cut > 0.1) m = Math.max(m, 1 - Math.abs(o) / 30); }
  return m;
}
// A tuft of dry bunchgrass: a fan of thin blades from one root; far off, one stroke.
function tuft(out, x, y0, d, h, r) {
  const col = jitter(r() < 0.5 ? C.grass : C.grassDry, r, 0.08), z = -d;
  const nb = d < 40 ? 7 : d < 110 ? 4 : 1;
  if (nb === 1) { out(x, y0 + h * 0.4, z, h * 0.45, h * 0.45, h * 0.35, col[0] * 0.92, col[1] * 0.92, col[2] * 0.92, 1, 0, 0, 0, 1, KIND.HEDGE); return; }
  const w = limb(h * 0.05, d);
  for (let k = 0; k < nb; k++) {
    const a = (k / (nb - 1) - 0.5) * 1.5 + (r() - 0.5) * 0.3, L = h * (0.7 + 0.4 * r());
    const ux = Math.sin(a), uy = Math.cos(a), uz = (r() - 0.5) * 0.4;
    const c = mul3(col, 0.82 + 0.3 * r());
    ell(out, x + ux * L * 0.5, y0 + uy * L * 0.5, z + uz * L * 0.5, L * 0.5, w, w, ux, uy, uz, c, KIND.HEDGE);
  }
}
function* scrub(ctx, out, W, dLo, dHi, n, opts = {}) {
  const rng = ctx.rng;
  const A = Math.pow(dLo, 0.45), B = Math.pow(dHi, 0.45);
  const yl = opts.yl || 0;
  for (let k = 0; k < n; k++) {
    const d = Math.pow(A + rng() * (B - A), 1 / 0.45);
    const w0 = 1.2;
    const x = w0 + rng() * (ctx.length - 2 * w0), wx = ctx.x0 + x;
    const cl = noise2(wx / 90, d / 90, W.ws + 71), pick = rng(), sz = rng(), ci = Math.floor(rng() * 4), cnt = rng();
    if (cnt > 0.3 + 1.2 * cl * cl) continue;
    const wa = washAt(W, wx, d);
    const y0 = W.H(wx, d) + yl;
    const nS = d < 25 ? 9 : d < 70 ? 7 : d < 150 ? 3 : 1;
    const sk = opts.small || 1;
    if (wa.cut > 0.3 && wa.floor < 0.5 && pick < 0.6) {
      // a wash's banks: mesquite
      const w = 1.8 + 2.4 * sz, h = 1.2 + 1.6 * sz;
      bush(withMove(out, gPair(0, 1501, wx, d)), x, y0, d, w, h, jitter(C.mesquite, rng, 0.1), nS + 2, rng);
    } else if (pick < 0.46) {
      const w = (0.6 + 0.9 * sz) * sk, h = (0.4 + 0.5 * sz) * sk;
      bush(withMove(out, gPair(0, 1502, wx, d)), x, y0, d, w, h, C.sage[ci], nS, rng);
    } else if (pick < 0.6) {
      const w = (0.7 + 0.8 * sz) * sk, h = (0.55 + 0.55 * sz) * sk;
      bush(withMove(out, gPair(1, 1503, wx, d)), x, y0, d, w, h, C.rabbit, nS, rng, sz > 0.55 ? jitter(C.bloom, rng, 0.05) : null);
    } else if (pick < 0.93 || d > (opts.flowersTo || 220) || rng() > 0.12 + 0.88 * wetness(W, wx, d)) {
      // bunchgrass, a few tufts together
      const o = withMove(out, chorus(4 + ((bh(1505, wx, d) >>> 7) & 3)));
      const m = d < 80 ? 1 + Math.floor(sz * 4) : 1;
      for (let j = 0; j < m; j++) { const tx = x + (rng() - 0.5) * 1.6, td = d + (rng() - 0.5) * 1.2; tuft(o, tx, W.H(ctx.x0 + tx, td) + yl, td, (0.35 + 0.4 * rng()) * sk, rng); }
    } else {
      // a patch of wildflowers: each colour its own chorus groups
      const fi = Math.floor(sz * FLOWERS.length) % FLOWERS.length, m = d < 60 ? 7 : d < 130 ? 4 : 2, fc = FLOWERS[fi];
      const o = withMove(out, chorus((fi * 2 + ((bh(1504, wx, d) >>> 7) & 1)) & 7));
      const s = Math.max(0.07, 0.0013 * d);
      for (let j = 0; j < m; j++) {
        const fx = x + (rng() - 0.5) * 2.4, fd = d + (rng() - 0.5) * 1.6;
        const c = jitter(fc, rng, 0.08);
        o(fx, y0 + 0.16 + 0.2 * rng(), -fd, s * 1.2, s, s * 1.1, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER);
      }
    }
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// Life: windmills, tanks, a motel and a filling station on the road, corrals, a pickup, horses,
// hawks. All drawn larger than life (BIG) and standing in the open 45 to 170 m out.
// ---------------------------------------------------------------------------------------------
const BIG = { horse: 1.9, cow: 1.9, person: 1.9, pickup: 1.6, windmill: 1.35, tank: 1.35, motel: 1.35, station: 1.35, corral: 1.7, hawk: 2.4, house: 1.3 };
const SHIRTS = [[0.62, 0.16, 0.12], [0.16, 0.3, 0.55], [0.75, 0.72, 0.62], [0.2, 0.42, 0.3], [0.78, 0.55, 0.14], [0.12, 0.12, 0.13]];
const TROUSERS = [[0.18, 0.2, 0.3], [0.42, 0.36, 0.26], [0.14, 0.13, 0.13], [0.3, 0.3, 0.28]];
const SKIN = [[0.62, 0.44, 0.32], [0.45, 0.3, 0.2], [0.7, 0.55, 0.44], [0.32, 0.22, 0.15]];
function person(out, x, y0, d, fx, fd, rng, o = {}) {
  const S = 1, F = frame(x, y0, d, fx, fd), kind = KIND.OTHER;
  const shirt = o.shirt || SHIRTS[Math.floor(rng() * SHIRTS.length)], legs = o.legs || TROUSERS[Math.floor(rng() * TROUSERS.length)];
  const skin = o.skin || SKIN[Math.floor(rng() * SKIN.length)];
  const rl = limb(0.075 * S, d), ra = limb(0.055 * S, d), legsD = mul3(legs, 0.75);
  const hip = 0.92 * S, st = o.pose === 'walk' ? 0.26 * S : 0.04 * S;
  for (const side of [-1, 1]) strut(out, ...F(0, hip, side * 0.09 * S), ...F(side * st, 0.03, side * 0.1 * S), rl, side < 0 ? legs : legsD, 2, 1, kind);
  const ty = hip + 0.3 * S;
  ell(out, ...F(0, ty, 0), 0.32 * S, 0.19 * S, 0.12 * S, ...F.dir(0, 1, 0), shirt, kind);
  ell(out, ...F(0, ty + 0.25 * S, 0), 0.2 * S, 0.09 * S, 0.11 * S, ...F.dir(0, 0, 1), mul3(shirt, 1.06), kind);
  for (const side of [-1, 1]) strut(out, ...F(0, ty + 0.26 * S, side * 0.22 * S), ...F(-side * 0.04, ty - 0.28 * S, side * 0.24 * S), ra, side < 0 ? shirt : mul3(shirt, 0.78), 2, 1, kind);
  ell(out, ...F(0.02 * S, ty + 0.48 * S, 0), 0.12 * S, 0.14 * S, 0.12 * S, 0, 1, 0, skin, kind);
  const hat = o.hat || [0.6, 0.5, 0.36];
  ell(out, ...F(0.02 * S, ty + 0.6 * S, 0), 0.24 * S, 0.035 * S, 0.24 * S, 1, 0, 0, hat, kind);
  ell(out, ...F(0.02 * S, ty + 0.66 * S, 0), 0.12 * S, 0.08 * S, 0.12 * S, 1, 0, 0, hat, kind);
}
// Four-legged animals: a spec in metres (body half-length a, centre height by, radii rb, rw, neck
// n0 -> n1, head hl, legs lr).
const BEASTS = {
  horse: { a: 0.78, by: 1.28, rb: 0.34, rw: 0.3, n0: [0.6, 1.45], n1: [1.0, 1.95], hl: 0.34, lr: 0.06, tail: [-0.86, 1.42, -0.98, 0.7], mane: true },
  cow: { a: 0.86, by: 1.02, rb: 0.38, rw: 0.34, n0: [0.72, 1.1], n1: [1.02, 1.2], hl: 0.3, lr: 0.075, tail: [-0.9, 1.25, -0.96, 0.55] },
};
const HORSES = [[0.4, 0.23, 0.13], [0.54, 0.3, 0.16], [0.12, 0.1, 0.09], [0.66, 0.62, 0.56], [0.66, 0.5, 0.32]];
const CATTLE = [[0.08, 0.07, 0.07], [0.4, 0.18, 0.1], [0.5, 0.26, 0.14], [0.62, 0.56, 0.48], [0.1, 0.08, 0.07]];
function beast(out, x, y0, d, fx, fd, B, col, rng, o = {}) {
  const S = 1, F = frame(x, y0, d, fx, fd), kind = KIND.OTHER;
  const cs = mul3(col, 0.68), cl = mul3(col, 1.12), dark = mul3(col, 0.45);
  const rl = limb(B.lr * S, d), st = rng();
  const ly = (B.by - B.rb * 0.6) * S;
  for (const [lx, side] of [[0.66, 1], [-0.76, 1], [0.72, -1], [-0.7, -1]]) {
    const sw = (side > 0 ? st - 0.5 : 0.5 - st) * (lx > 0 ? 0.35 : -0.35) * B.a * S;
    const top = F(lx * B.a * S, ly, side * B.rw * 0.55 * S), knee = F(lx * B.a * S + sw * 0.4, ly * 0.45, side * B.rw * 0.55 * S);
    const foot = F(lx * B.a * S + sw, 0.02, side * B.rw * 0.55 * S);
    const lc = side > 0 ? mul3(cs, 0.8) : cs;
    strut(out, ...top, ...knee, rl * 1.3, lc, 1, 1, kind);
    strut(out, ...knee, ...foot, rl, lc, 1, 1, kind);
  }
  ell(out, ...F(0, B.by * S, 0), B.a * S, B.rb * S, B.rw * S, ...F.dir(1, 0.03, 0), col, kind);
  ell(out, ...F(0.05 * S, (B.by - B.rb * 0.45) * S, 0.02), B.a * 0.78 * S, B.rb * 0.55 * S, B.rw * 0.92 * S, ...F.dir(1, 0, 0), cs, kind);
  ell(out, ...F(B.a * 0.55 * S, (B.by + B.rb * 0.15) * S, 0), B.a * 0.4 * S, B.rb * 0.95 * S, B.rw * 0.95 * S, ...F.dir(1, 0.2, 0), cl, kind);
  const graze = !!o.graze;
  const n1 = graze ? [B.n0[0] + (B.n1[1] - B.n0[1]) * 0.6 + 0.2, 0.35] : B.n1;
  strut(out, ...F(B.n0[0] * S, B.n0[1] * S), ...F(n1[0] * S, n1[1] * S), limb(B.rb * 0.5 * S, d), col, 2, 1, kind);
  if (B.mane) strut(out, ...F((B.n0[0] - 0.05) * S, (B.n0[1] + 0.2) * S), ...F((n1[0] - 0.06) * S, (n1[1] + 0.12) * S), limb(0.06 * S, d), dark, 2, 1, kind);
  const hd = graze ? [0.25, -0.9] : [0.75, -0.55];
  ell(out, ...F((n1[0] + hd[0] * B.hl * 0.6) * S, (n1[1] + hd[1] * B.hl * 0.6) * S), B.hl * S, B.hl * 0.36 * S, B.hl * 0.3 * S, ...F.dir(hd[0], hd[1], 0), o.face || cl, kind);
  if (B.tail) strut(out, ...F(B.tail[0] * S, B.tail[1] * S), ...F(B.tail[2] * S, B.tail[3] * S), limb(0.07 * S, d), dark, 2, 1, kind);
}
// A rider on a horse: the horse, and a person sitting astride it.
function rider(out, x, y0, d, dir, rng) {
  const col = HORSES[Math.floor(rng() * HORSES.length)];
  beast(out, x, y0, d, dir, 0, BEASTS.horse, col, rng);
  const F = frame(x, y0, d, dir, 0), shirt = SHIRTS[Math.floor(rng() * SHIRTS.length)];
  ell(out, ...F(0.05, 2.0, 0), 0.3, 0.2, 0.13, ...F.dir(0, 1, 0), shirt, KIND.OTHER);
  for (const side of [-1, 1]) strut(out, ...F(0.05, 1.72, side * 0.18), ...F(0.18, 1.05, side * 0.34), limb(0.07, d), TROUSERS[0], 2, 1, KIND.OTHER);
  ell(out, ...F(0.07, 2.42, 0), 0.12, 0.14, 0.12, 0, 1, 0, SKIN[Math.floor(rng() * 4)], KIND.OTHER);
  ell(out, ...F(0.07, 2.54, 0), 0.26, 0.035, 0.26, 1, 0, 0, [0.62, 0.52, 0.38], KIND.OTHER);
  ell(out, ...F(0.07, 2.6, 0), 0.12, 0.08, 0.12, 1, 0, 0, [0.62, 0.52, 0.38], KIND.OTHER);
}

// A pickup, side on: a lower body, a cab with dark windows, a bed, four wheels. Rigid (STILL).
const PAINT = [[0.55, 0.16, 0.12], [0.2, 0.32, 0.5], [0.72, 0.7, 0.64], [0.3, 0.4, 0.3], [0.66, 0.52, 0.2], [0.16, 0.16, 0.17], [0.46, 0.4, 0.34]];
function* pickup(out, x, y0, d, dir, r, s, col = PAINT[Math.floor(r() * PAINT.length)], lights = false) {
  out = withMove(out, MOVE.STILL);
  const kind = KIND.OTHER, L = 5.2, W = 1.9, yb = y0 + 0.36;
  yield* box(out, x, yb, d, 1, 0, L, W, 0.72, col, s, kind, r);
  yield* box(out, x - dir * 0.5, yb + 0.72, d, 1, 0, 2.0, W * 0.9, 0.64, col, s * 0.8, kind, r, {
    colorAt: (f, u, v, c) => (f < 4 && v > 0.08 && v < 0.54 && (f > 1 || (u > 0.12 && u < 1.88 && Math.abs(u - 1.0) > 0.08)) ? GLASS : c),
  });
  yield* box(out, x + dir * 1.55, yb + 0.72, d, 1, 0, 1.9, W, 0.28, mul3(col, 0.9), s * 0.8, kind, r, { top: mul3(col, 0.4) });
  for (const wx of [-1.6, 1.6]) for (const side of [-1, 1]) wheel(out, x + wx, y0 + 0.38, -(d + side * (W / 2 + 0.02)), 0.38, 0, side < 0 ? 1 : -1, kind);
  if (lights) {
    // headlamps and the light they throw on the road ahead
    const fxp = x - dir * (L / 2 + 0.05);
    for (const o of [-0.62, 0.62]) out(fxp, yb + 0.45, -(d + o), 0.12, 0.1, 0.1, 1, 0.94, 0.8, 1, 0, 0, 0, 1, KIND.LIGHT, MOVE.STILL);
    out(fxp - dir * 7, y0 + 0.08, -d, 6, 0.05, 1.8, 1, 0.9, 0.7, 0.16, 0, 0, 0, 1, KIND.LIGHT, MOVE.STILL);
    out(x + dir * (L / 2 + 0.05), yb + 0.4, -(d - W / 2 + 0.2), 0.08, 0.08, 0.08, 1, 0.12, 0.08, 1, 0, 0, 0, 1, KIND.LIGHT, MOVE.STILL);
  }
}
// Dust raised behind a vehicle on a dirt road: soft pale puffs that billow (MOVE.VAPOUR).
function dust(out, x, y0, d, dir, r, n = 9) {
  for (let k = 0; k < n; k++) {
    const t = k / n, s = 0.9 + 3.6 * t;
    const c = jitter(mix3(C.soilPale, C.soil, 0.3), r, 0.05);
    out(x + dir * (3.2 + 16 * t), y0 + 0.8 + s * 0.55, -(d + (r() - 0.5) * 2 + 1.5 * t), s, s * 0.7, s * 0.8, c[0], c[1], c[2], 0.42 * (1 - 0.7 * t), 0, 0, 0, 1, KIND.OTHER, MOVE.VAPOUR);
  }
}

// Struts of a lattice frame, thick enough to stay lines at their distance.
const frameR = (d, k = 1) => Math.max(0.055, 0.00065 * d) * k;
// Windmill pump: a braced steel lattice tower, a many-bladed wheel turning (MOVE.SPIN_FAST), a
// tail vane, the pump rod, and a round stock tank. S scales it (the blades are not drawn through a
// magnifier: their thin axis carries the distance to the hub).
function* windmill(ctx, out, x, y0, d, rng, S) {
  const H = (9 + 2 * rng()) * S, steel = [0.36, 0.33, 0.3], r = frameR(d) * Math.sqrt(S);
  const tone = (k) => mul3(steel, k);
  const Cn = [[-1, -1, 1.12], [1, -1, 0.92], [1, 1, 0.7], [-1, 1, 0.88]];
  const foot = 1.3 * S, top = 0.22 * S;
  const at = (c, t) => { const hw = foot + (top - foot) * t; return [x + c[0] * hw, y0 + t * H, -(d + c[1] * hw)]; };
  for (const c of Cn) strut(out, ...at(c, 0), ...at(c, 1), r, tone(c[2]), 8, 1, KIND.BUILDING);
  const tiers = [0.03, 0.27, 0.48, 0.66, 0.82, 0.96];
  for (let f = 0; f < 4; f++) {
    const a = Cn[f], b = Cn[(f + 1) % 4], k = (a[2] + b[2]) * 0.47;
    for (let i = 0; i + 1 < tiers.length; i++) {
      strut(out, ...at(a, tiers[i + 1]), ...at(b, tiers[i + 1]), r * 0.6, tone(k), 2, 1, KIND.BUILDING);
      if ((i + f) % 2) strut(out, ...at(a, tiers[i]), ...at(b, tiers[i + 1]), r * 0.5, tone(k), 3, 1, KIND.BUILDING);
      else strut(out, ...at(b, tiers[i]), ...at(a, tiers[i + 1]), r * 0.5, tone(k), 3, 1, KIND.BUILDING);
    }
  }
  if (out.due()) yield;
  const R = 2.1 * S, hy = y0 + H + 0.35 * S, cz = -d + 0.7 * S;
  for (let b = 0; b < 16; b++) {
    const th = (b / 16) * Math.PI * 2 + 0.2, c = jitter([0.62, 0.6, 0.56], rng, 0.08);
    blade(out, x, hy, cz, R * 0.97, th, Math.max(r * 1.1, 0.09 * S), Math.max(r * 1.8, 0.14 * S), c, 2, KIND.OTHER, MOVE.SPIN_FAST);
  }
  const P = (th, rho) => [x + rho * Math.cos(th), hy + rho * Math.sin(th), cz];
  for (const [rho, k] of [[R, 0.6], [R * 0.45, 0.5]]) {
    const seg = rho > 1 ? 24 : 14;
    for (let i = 0; i < seg; i++) strut(out, ...P((i / seg) * 2 * Math.PI, rho), ...P(((i + 1) / seg) * 2 * Math.PI, rho), r * k, tone(1.2), 1, 1, KIND.BUILDING);
  }
  out(x, hy, cz, 0.16 * S, 0.16 * S, 0.16 * S, steel[0] * 0.8, steel[1] * 0.8, steel[2] * 0.8, 1, 0, 0, 0, 1, KIND.BUILDING);
  const n = [0.78, 0, 0.62], tb = [x - n[0] * 3.1 * S, hy, -d - n[2] * 3.1 * S];
  strut(out, x, hy, -d, tb[0], tb[1], tb[2], r * 0.8, tone(1), 3, 1, KIND.BUILDING);
  const q = quatXTo(-n[0], 0, -n[2]);
  out(tb[0], hy + 0.05, tb[2], 0.45 * S, 0.38 * S, 0.035, 0.62, 0.48, 0.34, 1, q[0], q[1], q[2], q[3], KIND.BUILDING);
  strut(out, x, y0 + 0.2, -d, x, hy, -d, r * 0.45, tone(0.8), 4, 1, KIND.BUILDING);
  strut(out, x + 0.6 * S, y0 + 0.5, -(d + 0.4), x + 3.6 * S, y0 + 0.9, -(d + 1.6 * S), r * 0.7, tone(0.9), 2, 1, KIND.BUILDING);
  yield* lathe(out, x + 4.8 * S, y0 - 0.1, d + 2 * S, 1.2 * S, () => 1.7 * S, [0.52, 0.5, 0.46], Math.max(0.15, sOf(out, d, 1.2)), rng, KIND.BUILDING, true);
}
// A water tank on a timber trestle (as saltflat.js waterTower): a hooped wooden tank with a cone roof
// on four splayed, cross-braced legs.
function* tankTower(ctx, out, x, y0, d, rng, S) {
  const legH = 7.5 * S, R = 2.4 * S, TH = 3.4 * S, wood = [0.36, 0.28, 0.21], tankCol = [0.52, 0.4, 0.3];
  const r = frameR(d, 1.25 * Math.sqrt(S)), tone = (k) => mul3(wood, k);
  const Cn = [[-1, -1, 1.12], [1, -1, 0.92], [1, 1, 0.7], [-1, 1, 0.88]], foot = 2.6 * S, top = 1.8 * S;
  const at = (c, t) => { const hw = foot + (top - foot) * t; return [x + c[0] * hw, y0 + t * legH, -(d + c[1] * hw)]; };
  for (const c of Cn) strut(out, ...at(c, 0), ...at(c, 1), r, tone(c[2]), 7, 1, KIND.BUILDING);
  const tiers = [0.04, 0.37, 0.69, 0.98];
  for (let f = 0; f < 4; f++) {
    const a = Cn[f], b = Cn[(f + 1) % 4], k = (a[2] + b[2]) * 0.47;
    for (let i = 0; i + 1 < tiers.length; i++) {
      strut(out, ...at(a, tiers[i + 1]), ...at(b, tiers[i + 1]), r * 0.75, tone(k), 3, 1, KIND.BUILDING);
      strut(out, ...at(a, tiers[i]), ...at(b, tiers[i + 1]), r * 0.55, tone(k * 0.95), 4, 1, KIND.BUILDING);
    }
  }
  if (out.due()) yield;
  const ty = y0 + legH, p = Math.max(0.15, sOf(out, d, 1.2));
  out(x, ty - 0.12, -d, R * 0.62, 0.09 * S, R * 0.62, wood[0] * 0.7, wood[1] * 0.7, wood[2] * 0.7, 1, 0, 0, 0, 1, KIND.BUILDING);
  yield* lathe(out, x, ty, d, TH, () => R, tankCol, p, rng, KIND.BUILDING, true);
  yield* lathe(out, x, ty + TH, d, 1.4 * S, (t) => R * (1 - t) * 1.08, mul3(tankCol, 0.72), p, rng, KIND.BUILDING);
}
// A neon line: a lit tube and its glow after dark, painted glass by day.
function neon(out, a, b, rn, col, on) {
  if (on) {
    strut(out, ...a, ...b, rn, col, 2, 1, KIND.LIGHT);
    strut(out, a[0], a[1], a[2] + 0.05, b[0], b[1], b[2] + 0.05, rn * 3.5, col, 2, 0.18, KIND.LIGHT);
  } else strut(out, ...a, ...b, rn, mul3(col, 0.62), 2, 1, KIND.BUILDING);
}
// A pool of light lying on the ground or on a wall, after dark (a light: the tint passes it by).
function pool(out, x, y, d, rx, rz, c, o) { out(x, y + 0.06, -d, rx, 0.03, rz, c[0], c[1], c[2], o, 0, 0, 0, 1, KIND.LIGHT); }
// A roadside motel: a long low block of rooms under a walkway roof, an office at one end and a tall
// sign on two posts with a neon border and an arrow, lit after dark.
function* motel(ctx, out, x, y0, d, r, on) {
  const s = sOf(out, d, 0.8), kind = KIND.BUILDING;
  const units = 6 + Math.floor(r() * 4), uw = 3.6, W = units * uw, dep = 8, H = 3.2;
  const wall = [[0.78, 0.7, 0.56], [0.68, 0.76, 0.72], [0.8, 0.66, 0.6], [0.76, 0.74, 0.68]][Math.floor(r() * 4)];
  const door = [[0.22, 0.5, 0.55], [0.62, 0.2, 0.18], [0.7, 0.55, 0.16]][Math.floor(r() * 3)];
  const litRoom = [];
  for (let k = 0; k < units; k++) litRoom.push(on && r() < 0.6);
  yield* box(out, x, y0, d, 1, 0, W, dep, H, wall, s, kind, r, {
    top: [0.46, 0.44, 0.42],
    colorAt: (f, u, v, c) => {
      if (v > H - 0.45) return mul3(door, 1.1);
      if (f !== 0) return c;
      const k = Math.floor(u / uw), fu = u - k * uw;
      if (fu > 0.5 && fu < 1.4 && v < 2.25) return door;
      if (fu > 1.9 && fu < 3.1 && v > 1.0 && v < 2.1) return litRoom[k] ? [1, 0.8, 0.5, true] : GLASS;
      return c;
    },
  });
  yield* box(out, x, y0 + 2.75, d - dep / 2 - 0.9, 1, 0, W, 1.8, 0.16, mul3(wall, 0.85), s, kind, r);
  for (let k = 0; k <= units; k++) strut(out, x - W / 2 + k * uw, y0, -(d - dep / 2 - 1.7), x - W / 2 + k * uw, y0 + 2.75, -(d - dep / 2 - 1.7), limb(0.07, d), [0.7, 0.68, 0.64], 2, 1, kind);
  if (on) {
    // lamps under the walkway roof, and the light they lay on the walkway and the forecourt
    for (let k = 0; k < units; k++) { const lx = x - W / 2 + (k + 0.5) * uw; out(lx, y0 + 2.6, -(d - dep / 2 - 0.9), 0.14, 0.08, 0.14, 1, 0.86, 0.6, 1, 0, 0, 0, 1, KIND.LIGHT); }
    pool(out, x, y0, d - dep / 2 - 2.5, W * 0.5, 3.2, [1, 0.76, 0.46], 0.2);
  }
  if (out.due()) yield;
  const side = r() < 0.5 ? -1 : 1, ox = x + side * (W / 2 + 4);
  yield* box(out, ox, y0, d - 1, 1, 0, 6, 7, 4.2, mul3(wall, 0.95), s, kind, r, {
    top: [0.42, 0.4, 0.38],
    colorAt: (f, u, v, c) => (v > 3.7 ? mul3(door, 1.1) : f === 0 && u > 1 && u < 5 && v > 0.9 && v < 2.8 ? (on ? [1, 0.85, 0.6, true] : GLASS) : c),
  });
  const sx = ox + side * 7, sd = d - dep / 2 - 3, sy = y0 + 8.5 + 2 * r(), rp = limb(0.14, d);
  for (const o of [-1.4, 1.4]) strut(out, sx + o, y0, -sd, sx + o, sy, -sd, rp, [0.52, 0.5, 0.48], 3, 1, kind);
  const board = [[0.72, 0.18, 0.14], [0.16, 0.42, 0.46], [0.78, 0.62, 0.2]][Math.floor(r() * 3)];
  yield* box(out, sx, sy, sd, 1, 0, 4.8, 0.5, 2.6, board, s * 0.7, kind, r);
  const nc = [[1, 0.22, 0.4], [0.3, 1, 0.9], [1, 0.75, 0.2]][Math.floor(r() * 3)], rn = limb(0.06, d) * 1.2;
  const zf = -(sd - 0.3), corners = [[sx - 2.2, sy + 0.25], [sx + 2.2, sy + 0.25], [sx + 2.2, sy + 2.35], [sx - 2.2, sy + 2.35]];
  for (let k = 0; k < 4; k++) neon(out, [corners[k][0], corners[k][1], zf], [corners[(k + 1) % 4][0], corners[(k + 1) % 4][1], zf], rn, nc, on);
  for (let k = 0; k < 5; k++) {
    const lx = sx - 1.6 + k * 0.8;
    neon(out, [lx, sy + 0.8, zf], [lx, sy + 1.8, zf], rn * 0.8, [1, 0.95, 0.85], on);
    neon(out, [lx, sy + 1.8, zf], [lx + 0.45, sy + (k % 2 ? 0.8 : 1.8), zf], rn * 0.8, [1, 0.95, 0.85], on);
  }
  // an arrow on the posts under the board, pointing at the rooms: a straight shaft and a head
  const ay = sy - 0.9, tip = sx - side * 2.6;
  neon(out, [sx + side * 1.9, ay, zf], [tip, ay, zf], rn, nc, on);
  for (const dy of [-0.55, 0.55]) neon(out, [tip, ay, zf], [tip + side * 0.7, ay + dy, zf], rn, nc, on);
  if (on) pool(out, sx, y0, sd - 1, 5, 3, nc, 0.12);
  const nc2 = 1 + Math.floor(r() * 2);
  for (let k = 0; k < nc2; k++) yield* pickup(out, x - W / 2 + (1 + Math.floor(r() * (units - 1))) * uw, y0 + 0.05, d - dep / 2 - 4.5, r() < 0.5 ? 1 : -1, r, s * 0.7);
}
// A filling station: a canopy on four columns over two pumps, a kiosk, a price sign on a pole.
function* station(ctx, out, x, y0, d, r, on) {
  const s = sOf(out, d, 0.8), kind = KIND.BUILDING;
  const brand = [[0.7, 0.14, 0.1], [0.14, 0.32, 0.6], [0.2, 0.5, 0.28], [0.78, 0.55, 0.1]][Math.floor(r() * 4)];
  const L = 12, Wd = 7, ch = 4.8;
  for (const a of [-L / 2 + 1.5, L / 2 - 1.5]) for (const b of [-Wd / 2 + 1.2, Wd / 2 - 1.2]) strut(out, x + a, y0, -(d + b), x + a, y0 + ch, -(d + b), limb(0.16, d), [0.72, 0.72, 0.7], 3, 1, kind);
  yield* box(out, x, y0 + ch, d, 1, 0, L, Wd, 0.8, [0.78, 0.78, 0.76], s, kind, r, { top: [0.66, 0.66, 0.64], colorAt: (f, u, v, c) => (f < 4 && v > 0.2 && v < 0.6 ? brand : c) });
  if (on) {
    for (let k = 0; k < 4; k++) out(x - L / 2 + 1.5 + k * (L - 3) / 3, y0 + ch - 0.05, -d, 0.5, 0.05, 0.5, 1, 0.95, 0.85, 1, 0, 0, 0, 1, KIND.LIGHT);
    pool(out, x, y0, d, L * 0.55, Wd * 0.7, [1, 0.95, 0.85], 0.24);
  }
  for (const a of [-2.2, 2.2]) yield* box(withMove(out, MOVE.STILL), x + a, y0, d, 1, 0, 0.7, 0.5, 1.7, brand, s * 0.5, kind, r, { top: [0.78, 0.78, 0.76], colorAt: (f, u, v, c) => (v > 1.1 && v < 1.45 ? [0.75, 0.75, 0.72] : c) });
  if (out.due()) yield;
  const kx = x + (r() < 0.5 ? -1 : 1) * (L / 2 + 6);
  yield* box(out, kx, y0, d + 4, 1, 0, 8, 6, 3.4, [0.76, 0.74, 0.68], s, kind, r, {
    top: [0.5, 0.48, 0.46],
    colorAt: (f, u, v, c) => (v > 2.9 ? brand : f === 0 && u > 1 && u < 7 && v > 0.8 && v < 2.5 ? (on ? [1, 0.9, 0.7, true] : GLASS) : c),
  });
  const px = x + (kx > x ? -1 : 1) * (L / 2 + 4), pd = d - Wd / 2 - 2, top = y0 + 9 + 2 * r();
  strut(out, px, y0, -pd, px, top, -pd, limb(0.18, d), [0.5, 0.5, 0.5], 3, 1, kind);
  yield* box(out, px, top - 0.4, pd, 1, 0, 2.8, 0.45, 3.2, brand, s * 0.6, kind, r, {
    colorAt: (f, u, v, c) => (v < 1.9 && v > 0.3 && u > 0.35 && u < 2.45 && f < 2 ? (Math.floor(v / 0.55) % 2 ? (on ? [1, 0.97, 0.85, true] : [0.78, 0.78, 0.74]) : [0.12, 0.12, 0.12]) : c),
  });
  if (r() < 0.7) yield* pickup(out, x + (r() - 0.5) * 3, y0, d + 1.6, r() < 0.5 ? 1 : -1, r, s * 0.7);
}
// A small ranch house: a box with a low roof, a porch, windows lit after dark.
function* ranchHouse(ctx, out, x, y0, d, r, on) {
  const s = sOf(out, d, 0.8), kind = KIND.BUILDING, W = 10, dep = 7, H = 3;
  const wall = [[0.74, 0.7, 0.62], [0.62, 0.46, 0.34], [0.7, 0.62, 0.5]][Math.floor(r() * 3)];
  const lit = [on && r() < 0.8, on && r() < 0.5, on && r() < 0.5];
  yield* box(out, x, y0, d, 1, 0, W, dep, H, wall, s, kind, r, {
    top: [0.34, 0.3, 0.28],
    colorAt: (f, u, v, c) => {
      if (f !== 0) return c;
      const k = Math.floor(u / (W / 3)), fu = u - k * (W / 3);
      return fu > 1.0 && fu < 2.3 && v > 1.0 && v < 2.1 ? (lit[k] ? [1, 0.78, 0.46, true] : GLASS) : c;
    },
  });
  yield* box(out, x, y0 + H, d, 1, 0, W + 1, dep + 1, 0.5, [0.38, 0.3, 0.26], s, kind, r);
  if (on) pool(out, x, y0, d - dep / 2 - 2, W * 0.4, 2.2, [1, 0.76, 0.46], 0.16);
}
// A corral: post-and-rail rectangle with cattle in it and a rider at the gate.
function* corral(ctx, out, W, x, d, r, flash) {
  const S = BIG.corral, Lx = 18 * S, Ld = 10 * S, wood = [0.44, 0.35, 0.26], kind = KIND.FENCE;
  const posts = [];
  const nx = Math.round(Lx / 2.6), nd = Math.round(Ld / 2.6);
  for (let i = 0; i <= nx; i++) { posts.push([x - Lx / 2 + i * Lx / nx, d - Ld / 2]); posts.push([x - Lx / 2 + i * Lx / nx, d + Ld / 2]); }
  for (let j = 1; j < nd; j++) { posts.push([x - Lx / 2, d - Ld / 2 + j * Ld / nd]); posts.push([x + Lx / 2, d - Ld / 2 + j * Ld / nd]); }
  const ph = 1.7 * S, rp = limb(0.09 * S, d), rr = limb(0.055 * S, d);
  for (const [px, pd] of posts) { const y = W.H(ctx.x0 + px, pd); strut(out, px, y - 0.2, -pd, px, y + ph, -pd, rp, mul3(wood, 0.9), 2, 1, kind); }
  const rail = (ax, ad, bx, bd) => {
    const ya = W.H(ctx.x0 + ax, ad), yb = W.H(ctx.x0 + bx, bd);
    for (const f of [0.4, 0.72, 1.0]) strut(out, ax, ya + ph * f, -ad, bx, yb + ph * f, -bd, rr, wood, Math.max(2, Math.round(Math.hypot(bx - ax, bd - ad) / 1.6)), 1, kind);
  };
  rail(x - Lx / 2, d - Ld / 2, x + Lx / 2 * 0.55, d - Ld / 2);   // a gate gap at the near side
  rail(x - Lx / 2, d + Ld / 2, x + Lx / 2, d + Ld / 2);
  rail(x - Lx / 2, d - Ld / 2, x - Lx / 2, d + Ld / 2);
  rail(x + Lx / 2, d - Ld / 2, x + Lx / 2, d + Ld / 2);
  if (out.due()) yield;
  const n = 3 + Math.floor(r() * 5);
  for (let k = 0; k < n; k++) {
    const cx = x + (r() - 0.5) * (Lx - 6), cd = d + (r() - 0.5) * (Ld - 4), y = W.H(ctx.x0 + cx, cd);
    const dir = r() < 0.5 ? 1 : -1, col = CATTLE[Math.floor(r() * CATTLE.length)];
    beast(magOut(out, cx, y, -cd, BIG.cow, flash), cx, y, cd, dir, (r() - 0.5) * 0.4, BEASTS.cow, col, r, { graze: r() < 0.5, face: r() < 0.4 ? [0.74, 0.72, 0.66] : null });
  }
  if (r() < 0.7) {
    const gx = x + Lx * 0.4, gd = d - Ld / 2 - 5, y = W.H(ctx.x0 + gx, gd);
    rider(magOut(out, gx, y, -gd, BIG.horse, flash), gx, y, gd, r() < 0.5 ? 1 : -1, r);
  }
  // a stock tank by the fence
  yield* lathe(out, x - Lx / 2 - 4, W.H(ctx.x0 + x - Lx / 2 - 4, d) - 0.1, d, 1.1, () => 2.2, [0.52, 0.5, 0.46], Math.max(0.15, sOf(out, d, 1.2)), r, KIND.BUILDING, true);
}
// A hawk soaring: broad wings held in a shallow V (FLIGHT.SOAR), a fan of rufous tail, pale front.
function hawk(out, x, y, d, dir, S) {
  const z = -d, c = [0.3, 0.2, 0.13], belly = [0.74, 0.66, 0.54], tail = [0.62, 0.3, 0.16], K = KIND.OTHER;
  flyBody(out, x, y, z, 0.3 * S, 0.1 * S, c, Q_ID, K, FLIGHT.SOAR);
  flyBody(out, x + dir * 0.06 * S, y - 0.03 * S, z + 0.04 * S, 0.2 * S, 0.07 * S, belly, Q_ID, K, FLIGHT.SOAR);
  flyBody(out, x + dir * 0.34 * S, y + 0.02 * S, z, 0.09 * S, 0.07 * S, c, Q_ID, K, FLIGHT.SOAR);
  flyBody(out, x - dir * 0.4 * S, y, z, 0.18 * S, 0.09 * S, tail, Q_ID, K, FLIGHT.SOAR);
  for (const sg of [-1, 1]) {
    const mx = x - dir * 0.02 * S, my = y + 0.16 * S, mz = z + sg * 0.55 * S;
    flyWing(out, x, y, z + sg * 0.06 * S, mx, my, mz, limb(0.13 * S, d), mul3(c, 1.15), 2, y, K, FLIGHT.SOAR);
    flyWing(out, mx, my, mz, x - dir * 0.1 * S, y + 0.4 * S, z + sg * 1.1 * S, limb(0.1 * S, d), mul3(belly, 0.9), 2, y, K, FLIGHT.SOAR);
  }
}

// --- Places: one chance per PC metres of line, a pure function of the world seed --------------
const PC = 520;
const KINDS = ['windmill', 'tank', 'motel', 'station', 'corral', 'pickup', 'horses', 'ranch'];
const KW = [1.3, 0.8, 0.9, 0.8, 1.0, 1.0, 1.0, 0.7];
function placeIn(W, i) {
  return cache(W.places, i, () => {
    const r = makeRng(hashInts(W.ws, 5101, i));
    const u = r(), xx = r(), dd = r(), kk = r(), seed = Math.floor(r() * 4294967296) >>> 0;
    if (u > 0.78) return null;
    const wx = (i + 0.15 + 0.7 * xx) * PC;
    let t = 0, tot = 0;
    for (const w of KW) tot += w;
    let a = kk * tot, kind = KINDS[KINDS.length - 1];
    for (let k = 0; k < KW.length; k++) { a -= KW[k]; if (a <= 0) { kind = KINDS[k]; break; } }
    const rd = roadD(W, wx);
    const roadside = kind === 'motel' || kind === 'station' || kind === 'pickup';
    if (roadside && rd < 0) kind = kind === 'pickup' ? 'horses' : 'windmill';
    let d = 50 + 110 * dd;
    if (kind === 'motel' || kind === 'station') d = rd + (kind === 'motel' ? 22 : 16);
    else if (kind === 'pickup') d = rd;
    else if (rd > 0 && Math.abs(d - rd) < 30) d = rd + (d > rd ? 30 : -30);
    if (d < 42) d = 42 + (42 - d);
    void t;
    return { kind, x: wx, d, seed };
  });
}
// Is (wx, d) where a place stands (so cacti and bushes keep clear)?
function busy(W, wx, d) {
  const i = Math.floor(wx / PC);
  for (let k = i - 1; k <= i + 1; k++) {
    const p = placeIn(W, k);
    if (!p) continue;
    const rx = p.kind === 'motel' ? 60 : p.kind === 'corral' ? 30 : 22;
    if (Math.abs(wx - p.x) < rx && Math.abs(d - p.d) < 26) return true;
  }
  const rd = roadD(W, wx);
  return rd > 0 && Math.abs(d - rd) < 4;
}
function* places(ctx, out, W) {
  const on = lightsOn(ctx);
  for (const { i } of cellsAround(ctx, PC, 90)) {
    const p = placeIn(W, i);
    if (!p || p.d < ctx.zNear || p.d >= ctx.zFar) continue;
    const r = makeRng(p.seed), x = p.x - ctx.x0, d = p.d, y0 = W.H(p.x, d) - 0.1;
    const flash = MOVE.FLASH;
    if (p.kind === 'windmill') {
      yield* windmill(ctx, out, x, y0, d, r, BIG.windmill);
      const n = Math.floor(r() * 4);
      for (let k = 0; k < n; k++) { const cx = x + 8 + 14 * r(), cd = d + (r() - 0.5) * 16, y = W.H(ctx.x0 + cx, cd); beast(magOut(out, cx, y, -cd, BIG.cow, flash), cx, y, cd, r() < 0.5 ? 1 : -1, (r() - 0.5) * 0.4, BEASTS.cow, CATTLE[Math.floor(r() * CATTLE.length)], r, { graze: r() < 0.6 }); }
      if (r() < 0.5) yield* ranchHouse(ctx, magOut(out, x - 26, y0, -(d + 10), BIG.house, chorus((bh(5201, p.x, d) >>> 7) & 7)), x - 26, y0, d + 10, r, on);
    } else if (p.kind === 'tank') {
      yield* tankTower(ctx, withMove(out, gPair(0, 5202, p.x, d)), x, y0, d, r, BIG.tank);
    } else if (p.kind === 'motel') {
      yield* motel(ctx, magOut(out, x, y0, -d, BIG.motel, chorus(Math.floor(r() * 8))), x, y0, d, r, on);
    } else if (p.kind === 'station') {
      yield* station(ctx, magOut(out, x, y0, -d, BIG.station, chorus(Math.floor(r() * 8))), x, y0, d, r, on);
    } else if (p.kind === 'corral') {
      yield* corral(ctx, out, W, x, d, r, flash);
    } else if (p.kind === 'pickup') {
      const dir = r() < 0.5 ? 1 : -1, s = sOf(out, d, 0.6);
      yield* pickup(magOut(out, x, y0, -d, BIG.pickup), x, y0 + 0.1, d, dir, r, s, undefined, on);
      if (!on) dust(out, x, y0, d, dir, r, Math.max(4, Math.round(9 * Math.sqrt(Math.min(1, out.density)))));
    } else if (p.kind === 'horses') {
      const n = 3 + Math.floor(r() * 4);
      for (let k = 0; k < n; k++) {
        const hx = x + (r() - 0.5) * 30, hd = d + (r() - 0.5) * 14, y = W.H(ctx.x0 + hx, hd);
        beast(magOut(out, hx, y, -hd, BIG.horse, flash), hx, y, hd, r() < 0.5 ? 1 : -1, (r() - 0.5) * 0.5, BEASTS.horse, HORSES[Math.floor(r() * HORSES.length)], r, { graze: r() < 0.6 });
      }
      if (r() < 0.5) { const hx = x + 18, y = W.H(ctx.x0 + hx, d - 4); rider(magOut(out, hx, y, -(d - 4), BIG.horse, flash), hx, y, d - 4, r() < 0.5 ? 1 : -1, r); }
    } else if (p.kind === 'ranch') {
      yield* ranchHouse(ctx, magOut(out, x, y0, -d, BIG.house, chorus((bh(5203, p.x, d) >>> 7) & 7)), x, y0, d, r, on);
      const n = 1 + Math.floor(r() * 3);
      for (let k = 0; k < n; k++) { const hx = x + 14 + 10 * r(), hd = d + (r() - 0.5) * 10, y = W.H(ctx.x0 + hx, hd); beast(magOut(out, hx, y, -hd, BIG.horse, flash), hx, y, hd, r() < 0.5 ? 1 : -1, 0, BEASTS.horse, HORSES[Math.floor(r() * HORSES.length)], r, { graze: r() < 0.6 }); }
      if (r() < 0.6) { const hx = x - 9, y = W.H(ctx.x0 + hx, d - 6); person(magOut(out, hx, y, -(d - 6), BIG.person, flash), hx, y, d - 6, 1, 0, r); }
    }
    if (out.due()) yield;
  }
}
// Hawks: one chance per HC metres, soaring 18 to 40 m up, 45 to 110 m out.
const HC = 380;
function* hawks(ctx, out, W) {
  for (const { i } of cellsAround(ctx, HC, 40)) {
    const r = cache(W.hawks, i, () => { const q = makeRng(hashInts(W.ws, 5301, i)); return [q(), q(), q(), q()]; });
    if (r[0] > 0.32) continue;
    const fc = flightCell((i + 0.5) * HC + (r[1] - 0.5) * 200);
    const d = 45 + 65 * r[2], y = W.H(fc.wx, d) + 18 + 22 * r[3];
    if (d < ctx.zNear || d >= ctx.zFar) continue;
    hawk(out, fc.wx - ctx.x0, y, d, fc.dir, BIG.hawk);
  }
}

// ---------------------------------------------------------------------------------------------
// The pole line by the track
// ---------------------------------------------------------------------------------------------
// A telegraph pole (as saltflat.js): weathered timber, a lean, cross-arms with glass insulators.
function telegraphPole(ctx, out, x, d, y0, H, lean, tilt, arms, rng) {
  const c0 = jitter([0.38, 0.3, 0.22], rng, 0.08);
  const top = (dx, dz, k) => [x + lean * H + dx * k, y0 + H, -(d + dz * k)];
  for (const [dx, dz, t] of [[0, 0, 1], [-0.07, 0.03, 1.12], [0.07, -0.02, 0.78]]) strut(out, x + dx, y0, -(d + dz), ...top(dx, dz, 0.7), 0.075, mul3(c0, t), 5, 1, KIND.MAST);
  for (let a = 0; a < arms; a++) {
    const ay = y0 + H - 0.45 - a * 0.85, ax = x + lean * (ay - y0), c = mul3(c0, 0.92);
    strut(out, ax, ay - tilt * 0.85, -(d - 0.85), ax, ay + tilt * 0.85, -(d + 0.85), 0.06, c, 4, 1, KIND.MAST);
    for (const dd of [-0.6, 0.6]) {
      out(ax, ay + 0.1 + tilt * dd, -(d + dd), 0.045, 0.07, 0.045, 0.5, 0.66, 0.62, 1, 0, 0, 0, 1, KIND.MAST);
      out(ax, ay + 0.17 + tilt * dd, -(d + dd), 0.06, 0.03, 0.06, 0.62, 0.76, 0.7, 1, 0, 0, 0, 1, KIND.MAST);
    }
  }
}
const POLE_D = 10.5, POLE_H = 7;
function* poleLine(ctx, out, W) {
  const beat = ctx.beatMetres || 56;
  const first = Math.ceil(ctx.x0 / beat), last = Math.floor((ctx.x0 + ctx.length) / beat);
  const base = -ctx.terrain.shape.cutting - 0.3;
  for (let k = first; k <= last; k++) {
    const h = hashInts(W.ws, 801, k) / 4294967296;
    telegraphPole(ctx, out, k * beat - ctx.x0, POLE_D, base, POLE_H, (h - 0.5) * 0.05, (h > 0.9 ? 0.4 : 0.06) * (h - 0.5), 1, makeRng(hashInts(W.ws, 802, k)));
    if (out.due()) yield;
  }
  const list = [];
  for (const a of [0]) for (const dd of [-0.6, 0.6]) list.push({ d: POLE_D + dd, y: base + POLE_H - 0.45 - a * 0.85 + 0.22, sag: 0.85 + 0.05 * a, r: 0.013, color: [0.15, 0.13, 0.12] });
  yield* wires(ctx, out, beat, list, { step: 0.4 / Math.min(1, Math.sqrt(out.density)) });
}

// ---------------------------------------------------------------------------------------------
// Upright plants, by band
// ---------------------------------------------------------------------------------------------
function* plants(ctx, out, W, dLo, dHi, farStyle = false) {
  for (const { i } of cellsAround(ctx, PLC, 12)) {
    for (const p of plantsIn(W, i)) {
      if (p.d < dLo || p.d >= dHi || p.x < ctx.x0 - 10 || p.x > ctx.x0 + ctx.length + 10) continue;
      const r = makeRng(p.seed), x = p.x - ctx.x0, y0 = W.H(p.x, p.d);
      // the beat in turns: saguaros and yuccas on groups 1 and 3, Joshua trees on 0 and 2
      const o = withMove(out, gPair(p.type === 'joshua' ? 0 : 1, 1411, p.x, p.d));
      if (farStyle) { if (p.type === 'saguaro') saguaroFar(o, x, y0, p.d, p.h, r); else if (p.type === 'joshua') joshuaFar(o, x, y0, p.d, p.h, r); }
      else if (p.type === 'saguaro') saguaro(o, x, y0, p.d, p.h, r);
      else if (p.type === 'joshua') { if (p.d > 100) joshuaFar(o, x, y0, p.d, p.h, r); else joshua(o, x, y0, p.d, p.h, r); }
      else yucca(o, x, y0, p.d, p.h, r);
      if (out.due()) yield;
    }
  }
}

// ---------------------------------------------------------------------------------------------
// The surreal (all 0 at level 0)
// ---------------------------------------------------------------------------------------------
// scale: saguaros of impossible height in the near band, and a needle of rock far too tall.
function* giantCacti(ctx, out, W, amount) {
  for (const { i, wx0 } of cellsAround(ctx, 700, 40)) {
    const r = makeRng(hashInts(W.ws, 6101, i));
    if (r() > 0.5 * amount) continue;
    const wx = wx0 + r() * 700, d = 160 + 120 * r(), H = 30 + 30 * r();
    if (d >= ctx.zFar || d < ctx.zNear) continue;
    saguaro(withMove(out, gPair(1, 1411, wx, d)), wx - ctx.x0, W.H(wx, d), d, H, r, KIND.SURREAL);
    if (out.due()) yield;
  }
}
// logic: the same spire again and again along the line, in a row at one distance.
function* spireRow(ctx, out, W, amount) {
  const P = 260;
  for (const { i, wx0 } of cellsAround(ctx, P, 40)) {
    if (noise1(wx0 / 5000, W.ws + 6201) > 0.25 + amount * 1.2) continue;
    const F = cache(W.mid, 'row' + i, () => {
      const G = makeForm(W, { type: 'spire', wx: wx0 + P / 2, d: 820, rx: 9, rd: 8, h: 110, pe: 2.4, rough: 0.12, apron: 0.18, snap: false, seed: hashInts(W.ws, 6202) >>> 0 });
      G.pK = 0.0026; G.nCap = 1400; G.kind = KIND.SURREAL; G.aerial = 0.04;
      return G;
    });
    yield* drawForm(ctx, out, F);
  }
}
// topology: a butte floating off its base, its talus left on the ground; and an arch of rock far
// too thin to stand.
function* floaters(ctx, out, W, amount) {
  const FC = 2600;
  for (const { i, wx0 } of cellsAround(ctx, FC, 500)) {
    const F = cache(W.mid, 'fl' + i, () => {
      const r = makeRng(hashInts(W.ws, 6301, i));
      if (r() > 0.75) return null;
      const G = fit(W, { type: 'butte', wx: wx0 + r() * FC, d: 900 + 1200 * r(), rx: 40 + 40 * r(), rd: 30 + 30 * r(), h: 110 + 80 * r(), pe: 2.6, rough: 0.1, apron: 0.3, cotK: 0.8, seed: Math.floor(r() * 4294967296) >>> 0 }, 318, 3085);
      if (!G) return null;
      G.pK = 0.0026; G.nCap = 4000; G.kind = KIND.SURREAL; G.move = MOVE.SOLID; G.aerial = 0.06; G.liftK = 0.5 + 0.5 * r();
      return G;
    });
    if (!F || worldHashF(W, 6302, i) > amount * 1.4) continue;
    F.lift = (F.T - F.gC) * 0.55 * F.liftK;
    yield* drawForm(ctx, out, F);
  }
  const AC = 5200;
  for (const { i, wx0 } of cellsAround(ctx, AC, 400)) {
    const r = makeRng(hashInts(W.ws, 6401, i));
    if (r() > amount * 0.9) continue;
    yield* arch(ctx, out, W, wx0 + r() * AC, 700 + 900 * r(), 160 + 140 * r(), 70 + 60 * r(), r);
  }
}
const worldHashF = (W, s, i) => hashInts(W.ws, s, i) / 4294967296;
// An arch: two legs of rock and a span between them far too thin to stand, a tube of splats lying
// in its surface (the half the window sees).
function* arch(ctx, out, W, wx, d, span, H, r) {
  const o = withMove(out, MOVE.SOLID);
  const g = W.H(wx, d), bands = strataOf(W, wx);
  const p = Math.max(0.0026 * d / Math.sqrt(out.density), 1.2);
  const th = Math.max(2.2, 0.004 * d), kind = KIND.SURREAL;
  const pt = (t) => { const a = Math.PI * t; return [wx - span / 2 * Math.cos(a), g + H * Math.pow(Math.sin(a), 0.85)]; };
  const n = Math.max(12, Math.round(span * 1.8 / p));
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n, [ax, ay] = pt(t), [bx, by] = pt(Math.min(1, t + 1 / n));
    const tx = bx - ax, ty = by - ay, tl = Math.hypot(tx, ty) || 1;
    const legW = 1 + 5 * Math.pow(Math.abs(t - 0.5) * 2, 6);       // thickening into the legs
    const R = th * legW;
    const b = bands.find((bb) => bb.y1 > ay) || bands[0];
    for (let j = 0; j < 6; j++) {
      const a = (j / 6 - 0.5) * Math.PI * 1.4;                     // round the near half of the tube
      const nx = -ty / tl * Math.sin(a), ny = tx / tl * Math.sin(a), nz = Math.cos(a);
      const c = mul3(b.c, 0.56 + 0.4 * Math.max(0, -nx) + 0.22 * Math.max(0, nz) + 0.15 * Math.max(0, ny));
      const q = quatXTo(tx / tl, ty / tl, 0);
      o(ax + nx * R - ctx.x0, ay + ny * R, -(d - nz * R), tl * 0.75, R * 0.62, R * 0.4, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], kind);
    }
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// Bands
// ---------------------------------------------------------------------------------------------
// The cut banks of the washes: where a wash runs out from the line its banks are a low wall of soil,
// darker than the flats, with a pale lip of caliche along the top. Drawn as its own strip of splats
// lying in the bank (the ground fill gives a step almost no samples). World things: each bank point
// is drawn by the chunk its x falls in.
function* washBanks(ctx, out, W, dLo, dHi) {
  const i0 = Math.floor((ctx.x0 - 700) / WC), i1 = Math.floor((ctx.x0 + ctx.length + 700) / WC);
  const sq = 1 / Math.sqrt(Math.min(1, out.density));
  for (let i = i0; i <= i1; i++) {
    const w = washIn(W, i);
    if (!w) continue;
    let d = Math.max(dLo, 14);
    while (d < dHi) {
      const st = Math.max(0.35, 0.006 * d) * sq;
      const fade = smooth(12, 30, d);
      const hw = (w.w0 + 0.012 * d) * 0.5, bw = 0.6 + hw * 0.18, cut = (w.depth + 0.0005 * d) * fade;
      const cx = washX(w, d), dxd = (washX(w, d + 1) - cx);
      for (const sgn of [-1, 1]) {
        const wx = cx + sgn * (hw + bw * 0.5);
        if (wx < ctx.x0 || wx >= ctx.x0 + ctx.length || cut < 0.25) continue;
        const top = W.H(wx + sgn * bw, d), bot = top - cut;
        // tangent along the bank (down the wash), and up the bank face
        let tx = dxd, tz = -1; const tl = Math.hypot(tx, tz); tx /= tl; tz /= tl;
        const ux = sgn * bw, uy = cut, ul = Math.hypot(ux, uy);
        const q = quatBasis(tx, 0, tz, ux / ul, uy / ul, 0);
        const r = makeRng(hashInts(w.salt, Math.floor(d * 10), sgn + 2));
        const lit = sgn < 0 ? 1.08 : 0.74;
        const c = mul3(jitter(C.bankFace, r, 0.06), lit * (0.85 + 0.25 * noise1(d / 3, w.salt + sgn)));
        out(wx - ctx.x0, (top + bot) * 0.5, -d, st * 0.7, ul * 0.5, st * 0.1, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], KIND.GROUND);
        // the lip
        const l = mul3(C.soilPale, 0.95 + 0.1 * r());
        out(wx + sgn * bw * 0.5 - ctx.x0, top - 0.06, -d, st * 0.7, 0.07, Math.max(0.12, st * 0.3), l[0], l[1], l[2], 1, 0, 0, 0, 1, KIND.GROUND);
        if (out.due()) yield;
      }
      d += st;
    }
  }
}
// Two-track dirt tracks: a pair of wheel ruts running out from the line across the flats to
// nowhere in particular, a stripe of grass between them. One chance per TC metres of line.
const TC = 640;
function trackIn(W, i) {
  return cache(W.tracks, i, () => {
    const r = makeRng(hashInts(W.ws, 2501, i));
    if (r() > 0.5) return null;
    return { x0: (i + 0.2 + 0.6 * r()) * TC, slope: (r() - 0.5) * 1.4, amp: 6 + 14 * r(), mL: 60 + 90 * r(), d0: 34, d1: 140 + 160 * r(), salt: hashInts(W.ws, 2502, i) & 0xffff };
  });
}
const trackX = (t, d) => t.x0 + t.slope * (d - t.d0) + t.amp * (2 * noise1(d / t.mL, t.salt) - 1);
function* tracks(ctx, out, W, dLo, dHi) {
  const i0 = Math.floor((ctx.x0 - 500) / TC), i1 = Math.floor((ctx.x0 + ctx.length + 500) / TC);
  const sq = 1 / Math.sqrt(Math.min(1, out.density));
  for (let i = i0; i <= i1; i++) {
    const t = trackIn(W, i);
    if (!t) continue;
    let d = Math.max(dLo, t.d0);
    const end = Math.min(dHi, t.d1);
    while (d < end) {
      const st = Math.max(0.3, 0.005 * d) * sq;
      const cx = trackX(t, d), dx = trackX(t, d + 1) - cx, nl = Math.hypot(1, dx);
      // across the track: (1, -dx) normalised in (x, d)
      const ax = 1 / nl, ad = -dx / nl;
      const fade = 1 - smooth(end - 40, end, d);
      for (const o of [-0.85, 0.85]) {
        const wx = cx + ax * o, dd = d + ad * o;
        if (wx < ctx.x0 || wx >= ctx.x0 + ctx.length) continue;
        if (washAt(W, wx, dd).cut > 0.3) continue;
        const r = makeRng(hashInts(t.salt, Math.floor(d * 8), o > 0 ? 1 : 2));
        const c = mix3(soilColor(W, wx, dd, r), C.rut, 0.55 * fade);
        const q = quatBasis(ax, 0, -ad, 0, 1, 0);
        out(wx - ctx.x0, W.H(wx, dd) + 0.03, -dd, 0.26, 0.02, st * 0.8, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], KIND.GROUND);
      }
      d += st;
      if (out.due()) yield;
    }
  }
}
// Boulders loose on the flats (more where the rock is crowded), and the blocks fallen off the
// shelves. Small, so each is drawn by the chunk its centre falls in.
function* boulders(ctx, out, W, N) {
  const dens = Math.min(1, out.density), nPer = Math.round(50 + 150 * dens);
  for (const { i } of cellsAround(ctx, SHC, 60)) {
    for (const k of shelves(W, i).rocks) {
      if (k.wx < ctx.x0 || k.wx >= ctx.x0 + ctx.length || k.d < ctx.zNear + 3 || k.d > ctx.zFar - 3) continue;
      const r = makeRng(k.seed), x = k.wx - ctx.x0, y0 = Math.min(W.H(k.wx, k.d), W.H(k.wx - k.r, k.d), W.H(k.wx + k.r, k.d));
      facetRock(out, x, y0, k.d, k.r * (0.8 + 0.4 * r()), k.r * (0.5 + 0.4 * r()), k.r * (0.7 + 0.3 * r()), { color: jitter(k.c, r, 0.06), rng: r, n: nPer, slab: 0.5, cracks: 1 });
      if (out.due()) yield;
    }
  }
  const rng = ctx.rng;
  for (let k = 0; k < N; k++) {
    const d = 34 + 260 * Math.pow(rng(), 0.8), x = 3 + rng() * (ctx.length - 6), wx = ctx.x0 + x;
    const cty = country(W, wx), rr = 0.3 + 1.4 * rng() * rng(), seed = Math.floor(rng() * 4294967296) >>> 0, pick = rng();
    if (pick > 0.25 + 0.6 * cty || washAt(W, wx, d).floor > 0.3 || busy(W, wx, d)) continue;
    const r = makeRng(seed), hb = strataOf(W, wx).filter((q) => q.hard);
    facetRock(out, x, W.H(wx, d), d, rr * (0.8 + 0.5 * r()), rr * (0.5 + 0.4 * r()), rr * (0.7 + 0.4 * r()), { color: jitter(hb[Math.floor(r() * hb.length)].c, r, 0.07), rng: r, n: Math.round(nPer * 0.6), slab: 0.4, cracks: 1 });
    if (out.due()) yield;
  }
}
// Pebbles and cobbles of the region's rock lying on the soil, thicker in patches (desert pavement):
// each a lit top over a dark foot, so it reads as a stone and not as a hole. Chunk-local.
function* pebbles(ctx, out, W, dLo, dHi, n) {
  const rng = ctx.rng, A = Math.pow(dLo, 0.5), B = Math.pow(dHi, 0.5);
  for (let k = 0; k < n; k++) {
    const d = Math.pow(A + rng() * (B - A), 2), x = 0.5 + rng() * (ctx.length - 1), wx = ctx.x0 + x;
    const pv = noise2(wx / 25, d / 20, W.ws + 91), keep = rng(), rr = (0.07 + 0.25 * rng() * rng()) * (1 + d / 120), pick = rng();
    if (keep > 0.15 + 1.4 * pv * pv || washAt(W, wx, d).floor > 0.3) continue;
    const y = W.H(wx, d), hb = strataOf(W, wx);
    const base = pick < 0.3 ? mix3(C.varnish, C.stone, 0.5) : hb[Math.floor(pick * hb.length)].c;
    const top = jitter(mul3(mix3(base, C.stone, 0.3), 1.15), rng, 0.08), foot = mul3(top, 0.45);
    // lifted clear of the ground fill's splats (a few cm thick near the line)
    const lift = 0.04 + 0.004 * d;
    out(x + rr * 0.25, y + lift * 0.6, -(d + rr * 0.1), rr * 1.3, 0.02, rr * 0.9, foot[0], foot[1], foot[2], 0.8, 0, 0, 0, 1, KIND.GROUND);
    out(x, y + lift + rr * 0.4, -d, rr, rr * 0.5, rr * 0.8, top[0], top[1], top[2], 1, 0, 0, 0, 1, KIND.GROUND);
    if (out.due()) yield;
  }
}
// The right-of-way fence: cedar posts every FENCE_S metres FENCE_D out, four strands of barbed
// wire, a post here and there leaning or missing, and a gap where a wash runs under it. World things
// placed from hashes of the post index, so the fence runs on across chunk borders.
const FENCE_D = 16.5, FENCE_S = 4.2;
function* rowFence(ctx, out, W) {
  const k0 = Math.ceil(ctx.x0 / FENCE_S), k1 = Math.floor((ctx.x0 + ctx.length) / FENCE_S);
  const post = (k) => {
    const h = hashInts(W.ws, 811, k) / 4294967296, wx = k * FENCE_S;
    const gone = h < 0.04 || washAt(W, wx, FENCE_D).cut > 0.3;
    return { wx, h, gone, lean: h > 0.9 ? (h - 0.95) * 4 : (h - 0.5) * 0.06, y: W.H(wx, FENCE_D), H: 1.25 + 0.15 * (hashInts(W.ws, 812, k) / 4294967296) };
  };
  const wire = [0.32, 0.3, 0.28];
  for (let k = k0; k <= k1; k++) {
    const P = post(k), x = P.wx - ctx.x0;
    if (!P.gone) {
      const c = mul3([0.44, 0.38, 0.32], 0.8 + 0.4 * P.h);
      strut(out, x, P.y - 0.2, -FENCE_D, x + P.lean * P.H, P.y + P.H, -FENCE_D, 0.055, c, 3, 1, KIND.FENCE);
    }
    // the strands to the next post (drawn by the chunk the span starts in; a span ending past the
    // chunk's end is cut there)
    const Q = post(k + 1);
    if (P.gone && Q.gone) continue;
    const xe = Math.min(Q.wx - ctx.x0, ctx.length - 0.01);
    const f = (xe - x) / FENCE_S;
    for (const t of [0.3, 0.55, 0.8, 1.0]) {
      const ya = P.y + P.H * t - 0.05, yb = Q.y + Q.H * t - 0.05, sag = P.gone || Q.gone ? 0.25 : 0.04;
      strut(out, x + P.lean * P.H * t, ya, -FENCE_D, xe, ya + (yb - ya) * f - sag, -FENCE_D, limb(0.008, FENCE_D), wire, 2, 1, KIND.WIRE);
    }
    if (out.due()) yield;
  }
}
function* trackside(ctx, emit) {
  const [L, W] = local(ctx);
  const out = makeOut(L, emit, { zMargin: 1, detailK: 1.2 });
  const N = ctx.count;
  out.limit = N * 0.45;
  yield* poleLine(L, out, W);
  yield* plants(L, out, W, ctx.zNear, ctx.zFar);
  out.limit = N * 0.55;
  yield* rowFence(L, out, W);
  yield* scrub(L, out, W, 7, ctx.zFar, Math.round(N * 0.012), { flowersTo: 30, small: 0.6 });
  yield* pebbles(L, out, W, 5.5, ctx.zFar, Math.round(N * 0.03));
  const rest = out.left();
  yield* fillGround(L, out, {
    n: Math.round(rest * 0.04), dNear: 2.5, dFar: 4.4, power: 0, cover: 3.5, slope: false,
    color: (wx, d, r) => (d < 3.4 ? jitter(C.ballast, r, 0.25) : jitter([0.5, 0.38, 0.3], r, 0.2)),
  });
  yield* fillGround(L, out, {
    n: Math.round(rest * 0.07), dNear: 4.4, dFar: 6.6, power: 0, cover: 4, slope: false, flat: 0.4,
    color: (wx, d, r) => jitter(mix3([0.56, 0.42, 0.32], C.soil, noise2(wx / 3, d, W.ws + 6)), r, 0.14),
  });
  yield* fillGround(L, out, { dNear: 6.4, dFar: ctx.zFar + 1, power: 1.3, cover: 4.5, maxR: 0.025, color: (wx, d, r) => soilColor(W, wx, d, r) });
}

function* near(ctx, emit) {
  const [L, W] = local(ctx);
  const out = makeOut(L, emit, { detailK: 1.2 });
  const N = ctx.count;
  const dz = dials(ctx);
  out.limit = N * 0.5;
  // people, animals and buildings first: few splats, and nothing after them may crowd them out
  yield* places(L, out, W);
  yield* hawks(L, out, W);
  yield* plants(L, out, W, ctx.zNear, ctx.zFar);
  if ((dz.scale || 0) > 0) yield* giantCacti(L, out, W, dz.scale);
  out.limit = N * 0.6;
  for (const F of formsIn(L, W, NC, nearForms, 80)) yield* drawForm(L, out, F);
  for (const F of formsIn(L, W, SHC, shelves, 80)) yield* drawForm(L, out, F);
  out.limit = N * 0.64;
  yield* boulders(L, out, W, Math.round(N * 0.0006));
  out.limit = N * 0.68;
  yield* washBanks(L, out, W, ctx.zNear, ctx.zFar);
  yield* tracks(L, out, W, ctx.zNear, ctx.zFar);
  out.limit = N * 0.7;
  for (const { i } of cellsAround(L, NC, 40)) {
    for (const k of nearForms(W, i).rocks) {
      if (k.wx < ctx.x0 || k.wx >= ctx.x0 + ctx.length) continue;
      const r = makeRng(k.seed), x = k.wx - ctx.x0, y0 = Math.min(W.H(k.wx, k.d), W.H(k.wx - k.r, k.d), W.H(k.wx + k.r, k.d));
      facetRock(out, x, y0, k.d, k.r, k.r * (0.6 + 0.4 * r()), k.r * (0.7 + 0.3 * r()), { color: jitter(HARD[Math.floor(r() * HARD.length)], r, 0.06), rng: r, n: 260, slab: 0.6, cracks: 1 });
      if (out.due()) yield;
    }
  }
  out.limit = N * 0.72;
  yield* road(L, out, W, ctx.zNear, ctx.zFar);
  yield* pebbles(L, out, W, ctx.zNear, 140, Math.round(N * 0.012));
  out.limit = N * 0.8;
  yield* scrub(L, out, W, ctx.zNear, ctx.zFar, Math.round(N * 0.04));
  yield* fillGround(L, out, { power: 1.4, cover: 3.2, maxR: 0.03, color: (wx, d, r) => soilColor(W, wx, d, r) });
}

function* mid(ctx, emit) {
  const [L, W] = local(ctx);
  const out = makeOut(L, emit, { detailK: 1.5 });
  const N = ctx.count;
  const dz = dials(ctx);
  yield* drawForms(L, out, W, (c) => [...formsIn(c, W, MC, midForms, 900)], N * 0.72);
  if ((dz.topology || 0) > 0) yield* floaters(L, out, W, dz.topology);
  if ((dz.logic || 0) > 0) yield* spireRow(L, out, W, dz.logic);
  if ((dz.scale || 0) > 0) {
    for (const { i, wx0 } of cellsAround(L, 7000, 200)) {
      const F = cache(W.mid, 'needle' + i, () => {
        const r = makeRng(hashInts(W.ws, 6501, i));
        if (r() > 0.6) return null;
        const G = makeForm(W, { type: 'spire', wx: wx0 + r() * 7000, d: 1300 + 1000 * r(), rx: 18 + 10 * r(), rd: 15 + 8 * r(), h: 500 + 400 * r(), pe: 2.4, rough: 0.1, apron: 0.06, snap: false, seed: Math.floor(r() * 4294967296) >>> 0 });
        G.pK = 0.0026; G.nCap = 2600; G.kind = KIND.SURREAL; G.move = MOVE.SOLID; G.aerial = 0.08;
        return G;
      });
      if (F && worldHashF(W, 6502, i) < dz.scale * 0.8) yield* drawForm(L, out, F);
    }
  }
  out.limit = N * 0.78;
  yield* plants(L, out, W, ctx.zNear, 1100, true);
  // sage dotted over the flats: a chorus, a third of them lifting on each beat
  out.limit = N * 0.85;
  const rng = ctx.rng;
  for (let k = 0; k < N * 0.06; k++) {
    const d = 310 + 1700 * Math.pow(rng(), 1.6), x = rng() * ctx.length, wx = ctx.x0 + x;
    const cl = noise2(wx / 300, d / 300, W.ws + 66);
    if (rng() > 0.25 + 1.3 * cl * cl) continue;
    const s = 0.0026 * d * (0.6 + 0.8 * rng());
    const c = mul3(C.sage[k & 3], 0.62 + 0.2 * rng());
    out(x, W.H(wx, d) + s * 0.3, -d, s * 1.5, s * 0.45, s, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.HEDGE, chorus(k & 7));
    if (out.due()) yield;
  }
  yield* fillGround(L, out, { power: 1.25, cover: 3, maxR: 0.03, slope: false, color: (wx, d, r) => soilColor(W, wx, d, r) });
}

function* far(ctx, emit) {
  const [L, W] = local(ctx);
  const out = makeOut(L, emit);
  const N = ctx.count;
  yield* drawForms(L, out, W, (c) => [...formsIn(c, W, FCELL, farForms, 3200), ...formsIn(c, W, RIMC, rimForms, 7000)], N * 0.7);
  yield* fillGround(L, out, { power: 1.0, cover: 2.6, maxR: 0.03, slope: false, color: (wx, d, r) => soilColor(W, wx, d, r) });
}

export const mesaBiome = {
  name: 'mesa',
  palette: PAL,
  terrain: TERRAIN,
  hazeDist: 12000,
  shares: { trackside: 0.12, near: 0.36, mid: 0.32, far: 0.2 },
  beatKinds: [],
  beatGain: 1.5,
  horizon: 0.06,
  sky: { stars: 1.3, deep: 0.9, milkyWay: 1, clear: 0.9 },
  generators: { trackside, near, mid, far },
  // where a show should stand here: this scenery's own ground (events.js)
  ground: (wx, d, terrain) => world({ terrain }).H(wx, d),
};

// layout(seed, x0, x1): what stands where between world x0 and x1, for finding things.
// `seed` is the numeric world seed or a string (hashed as the previews do).
function layout(seed, x0, x1) {
  if (typeof seed === 'string') { let h = 2166136261 >>> 0; for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); } seed = h >>> 0; }
  const terrain = makeTerrain(seed, TERRAIN);
  const W = world({ terrain, seed });
  const list = [];
  for (let i = Math.floor(x0 / PC); i <= Math.floor(x1 / PC); i++) { const p = placeIn(W, i); if (p && p.x >= x0 && p.x < x1) list.push({ kind: p.kind, x: Math.round(p.x), d: Math.round(p.d) }); }
  for (let i = Math.floor(x0 / MC); i <= Math.floor(x1 / MC); i++) for (const F of midForms(W, i)) if (F.wx >= x0 && F.wx < x1) list.push({ kind: F.type, x: Math.round(F.wx), d: Math.round(F.d), h: Math.round(F.T - F.gC) });
  for (let i = Math.floor(x0 / NC); i <= Math.floor(x1 / NC); i++) for (const F of nearForms(W, i).forms) if (F.wx >= x0 && F.wx < x1) list.push({ kind: F.type, x: Math.round(F.wx), d: Math.round(F.d), h: Math.round(F.T - F.gC) });
  for (let i = Math.floor(x0 / SHC); i <= Math.floor(x1 / SHC); i++) for (const F of shelves(W, i).forms) if (F.wx >= x0 && F.wx < x1) list.push({ kind: 'shelf', x: Math.round(F.wx), d: Math.round(F.d), h: Math.round(F.T - F.gC) });
  for (let i = Math.floor(x0 / TC); i <= Math.floor(x1 / TC); i++) { const t = trackIn(W, i); if (t && t.x0 >= x0 && t.x0 < x1) list.push({ kind: 'track', x: Math.round(t.x0), d: 34 }); }
  for (let i = Math.floor(x0 / WC); i <= Math.floor(x1 / WC); i++) { const w = washIn(W, i); if (w && w.x0 >= x0 && w.x0 < x1) list.push({ kind: 'wash', x: Math.round(w.x0), d: 12 }); }
  for (let i = Math.floor(x0 / PLC); i <= Math.floor(x1 / PLC); i++) for (const p of plantsIn(W, i)) if (p.x >= x0 && p.x < x1 && p.d < 400) list.push({ kind: p.type, x: Math.round(p.x), d: Math.round(p.d), h: Math.round(p.h) });
  for (let i = Math.floor(x0 / FCELL); i <= Math.floor(x1 / FCELL); i++) for (const F of farForms(W, i)) if (F.wx >= x0 && F.wx < x1) list.push({ kind: 'far ' + F.type, x: Math.round(F.wx), d: Math.round(F.d), h: Math.round(F.T - F.gC) });
  return list.sort((a, b) => a.x - b.x);
}
export const _debug = { world, layout, placeIn, midForms, farForms, nearForms, roadD, washAt, PC, MC };
