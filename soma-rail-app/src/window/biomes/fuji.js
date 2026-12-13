// "Fuji": Japan from a local line, with one great snow-capped cone holding its place behind it all
// for many kilometres while the near country races past.
//
// The line runs through stretches of four kinds, each 1.2 to 2.8 km long, one into the next over a
// few hundred metres (bnd(), kindOf(), secAt()), every kind coming round once in each run of four:
//   VALLEY   a steep cedar valley: wooded hillsides rising from 60-160 m out to 100-300 m, dark sugi
//            in tiers of separate spires with broadleaves and the season's maples or cherries among
//            them, bamboo at the foot, a stream along the floor; side valleys cut back into the
//            hills every 500 m or so (gapSite) and frame the mountain through their saddles (it is
//            in view for about half of a valley); a red arched footbridge over a side stream, a
//            farmhouse or two on a side valley's floor, a vermilion torii at the foot of a long flight
//            of stone steps climbing straight up the face into the cedars to a shrine roof, mist
//            drifting low in the side valleys
//   TERRACE  stepped rice terraces climbing away from the line (rows of flat water or rice, each
//            behind a grassy riser drawn as its own face), round tea hills striped with clipped rows
//            along their contours and frost fans on poles, heavy-roofed farmhouses, tea pickers
//   COAST    the sea on the window's side out to a real horizon: a rocky shore with foam, islets of
//            pale weathered tuff capped with scrub and black pines (as at Matsushima), a torii
//            standing in the water, a fishing harbour with its breakwater, a small lighthouse, moored
//            boats and nets, boats out on the water
//   TOWN     a small town: a station platform under a canopy, a level crossing with children waiting,
//            tight streets of two-storey houses under tiled roofs with shop signs, lanterns and
//            vending machines, utility poles and their tangle of wires, a temple and a pagoda over
//            the roofs, cherry trees, rice fields at the edge
// Behind every land section the country goes on as wooded ridges receding in the haze (backH), and
// over it all stands Fuji.
//
// Structure (as autumn.js and tropics.js): one pure layout of WORLD x and distance, hashed from the
// world seed and cached per world: the sections, the valley's foot and side valleys, the terrace rows,
// the tea hills, shrines, bridges, the harbour, islets, the town's plots. Every band reads from it
// and draws what falls inside it, so nothing jumps at a chunk seam or a band border. Only the ground
// fills use the chunk's own rng.
//
// Terrain: this file has its own height function (heightAt) and hands it to the kit through a copy of
// ctx (local()), so props stand on the same ground the fills draw. Steep ground is drawn without
// holes in two ways: every fill disc lying on a slope is stretched along it by sqrt(1 + slope^2), so
// it covers its share of the map however steep the face; and the wooded hillsides are clothed in
// crowns on a world grid whose rows are split where the slope climbs faster than a crown is tall
// (crowns()), so a face seen square on stays covered. Terrace risers (faces a metre high with no
// area on the map) are drawn as faces (terraceRisers()).
//
// Trunks: every tree whose foot can be seen stands on a bole() (the placed cedars, maples, cherries,
// persimmons and pines, and the front rank of every wood within about 420 m), a trunk sized from
// distance so it is as wide as its own motion smear, in a bark tone lighter than the shade behind it,
// with a lit sliver. Trees inside a wood keep their crowns only. Things in the sea (islets, boats) are
// tiled with small splats short along the line, never long slabs: see islet() and boat().
//
// Fuji: there is one, and it does not scroll past. It is a backdrop that stays with the journey (the
// engine's backdrop mesh), about 11 km out and 3.3-3.6 km high: see theFuji and backdropPose. It is
// drawn on a lattice anchored to the mountain (rows up its profile spaced by how fast they climb the
// window, columns round it). Lit from its surface normal against SUN; snow on the upper cone and
// down the gullies; cloud belts and cap clouds billow (MOVE.VAPOUR). The valley's near hills hide it
// for a few seconds at a time; the side valleys' saddles frame it.
//
// The beat (beatKinds holds only lights, so nothing answers in unison by default):
//   - every tree splat, trunk and crown, is tagged with its tree's grove group: cedars and pines take
//     0 or 2, broadleaves, maples, cherries and bamboo 1 or 3, the one or the other by the tree's
//     place (a checkerboard on the crown grid, a hash for placed trees), so neighbours alternate and
//     the two kinds never light on the same pair
//   - houses, shrine halls, torii, the pagoda and the station take a grove group from their place too
//   - tea rows answer as a chorus, row by row (chorus(row)), and so do the flowers along the lane, the
//     streams and the shop doors
//   - people and animals MOVE.FLASH; boats, kei trucks, carts, frost fans and the lighthouse MOVE.STILL;
//     carp streamers, noren, nets and banners MOVE.FLAG; valley mist and chimney smoke MOVE.VAPOUR;
//     cyclists MOVE.RIDE; birds on the wing MOVE.FLY; station and street lamps MOVE.CHASE
//
// Surreal dials (all 0 at level 0, so level 0 shows none of this):
//   scale     a torii vast enough to frame Fuji's summit; the temple pagoda grown to fifty storeys
//   topology  carp streamers the size of airships swimming through the sky; lanterns rising from the
//             town at dusk; the sea torii and the islets floating clear of the water
//   logic     a second, smaller Fuji beside the first, and small Fujis ringing the horizon
//   matter    the cherry blossom lifting off the trees in pale columns
import { hashInts, hashString, makeRng, noise1, noise2 } from '../rng.js';
import { makeTerrain } from '../terrain.js';
import {
  KIND, MOVE, makeOut, worldSeed, cellsAround, detail, shade, jitter, mul3, mix3, smooth, clamp, lerp,
  norm3, quatYaw, quatUpTo, quatXTo, overheadLine, blob, strut, conifer, treeSplats, SUN, rideCell,
  grove, chorus, facetRock, flightCell, flyBody, flyWing, FLIGHT, FLY_CELL, swayStrut, swayBlob,
} from './kit.js';

const PAL = {
  ground: [0.2, 0.3, 0.17],       // the backdrop below the horizon: between woods and fields
  foliage: [0.13, 0.22, 0.12],
  rock: [0.42, 0.41, 0.4],
  ballast: [0.44, 0.43, 0.41],
};

// Colours. Natural surfaces stay <= 0.8 per channel (kit.js caps them anyway).
const C = {
  ballast: [0.44, 0.43, 0.41],
  cess: [0.42, 0.39, 0.33],
  grass: [0.33, 0.45, 0.19],
  grassDry: [0.45, 0.45, 0.27],
  water: [0.64, 0.7, 0.76],          // flooded paddy: a mirror of the pale sky
  waterDull: [0.55, 0.6, 0.62],
  youngRice: [0.38, 0.56, 0.2],
  rice: [0.28, 0.46, 0.15],
  riceGold: [0.62, 0.54, 0.24],
  soil: [0.4, 0.33, 0.25],
  veg: [0.24, 0.42, 0.16],
  bund: [0.3, 0.4, 0.17],
  bundLit: [0.37, 0.47, 0.2],
  riser: [0.27, 0.38, 0.14],
  road: [0.36, 0.36, 0.37],
  roadLine: [0.78, 0.78, 0.74],
  path: [0.55, 0.52, 0.46],
  lane: [0.6, 0.58, 0.53],
  stream: [0.36, 0.46, 0.46],
  streamLit: [0.62, 0.68, 0.7],
  floor: [0.05, 0.08, 0.05],         // the ground under the woods
  woodFloor: [0.1, 0.15, 0.08],
  wood: [0.07, 0.13, 0.07],
  woodLit: [0.14, 0.22, 0.09],
  cedar: [0.08, 0.15, 0.1],
  teaRow: [0.2, 0.38, 0.1],
  teaLit: [0.36, 0.54, 0.16],
  teaPath: [0.2, 0.2, 0.12],
  yard: [0.5, 0.48, 0.44],
  street: [0.42, 0.41, 0.4],
  garden: [0.26, 0.38, 0.17],
  gravel: [0.6, 0.58, 0.53],
  // the sea and the shore
  seaNear: [0.12, 0.3, 0.34],
  seaMid: [0.2, 0.38, 0.46],
  seaFar: [0.5, 0.6, 0.7],
  swell: [0.08, 0.22, 0.28],
  glint: [0.8, 0.8, 0.78],
  foam: [0.78, 0.79, 0.78],
  shoreRock: [0.3, 0.28, 0.26],
  pebble: [0.5, 0.47, 0.42],
  sand: [0.55, 0.52, 0.44],
  wetRock: [0.17, 0.16, 0.16],
  concreteSea: [0.6, 0.6, 0.57],
  // Fuji
  snow: [0.8, 0.8, 0.8],
  snowShade: [0.46, 0.55, 0.72],
  fujiRock: [0.3, 0.25, 0.27],         // the dark red-brown cinder of the upper cone
  fujiRidge: [0.4, 0.34, 0.33],
  fujiForest: [0.1, 0.17, 0.15],
  fujiLow: [0.2, 0.3, 0.2],
  aerial: [0.42, 0.5, 0.64],
  cloud: [0.8, 0.8, 0.8],
  cloudShade: [0.6, 0.63, 0.68],
  mist: [0.74, 0.76, 0.76],
  // far land
  farField: [0.28, 0.38, 0.22],
  farField2: [0.36, 0.4, 0.27],
  farTown: [0.48, 0.47, 0.45],
  farHill: [0.1, 0.17, 0.12],
  // built things
  tile: [0.25, 0.27, 0.31],            // kawara: grey, a little blue
  tileDark: [0.14, 0.15, 0.17],
  thatch: [0.46, 0.38, 0.24],
  timber: [0.2, 0.14, 0.1],
  plaster: [0.76, 0.73, 0.65],
  concrete: [0.62, 0.62, 0.6],
  vermilion: [0.78, 0.22, 0.1],
  black: [0.08, 0.07, 0.07],
  stone: [0.55, 0.54, 0.5],
  glass: [0.14, 0.16, 0.19],
  cherry: [0.8, 0.64, 0.7],
  cherryDeep: [0.72, 0.5, 0.58],
  bark: [0.2, 0.16, 0.14],
  persimmon: [0.8, 0.42, 0.08],
  pine: [0.1, 0.18, 0.12],
  bambooLeaf: [0.25, 0.39, 0.15],
  bambooLit: [0.37, 0.5, 0.2],
  bambooCulm: [0.42, 0.5, 0.22],
};
const LIT = [1.0, 0.8, 0.5];         // a lit window: a light source (>= 0.97), ignores the tint
const LAMP = [1.0, 0.86, 0.6];

const TERRAIN = { cutting: 1.2 };   // the shape numbers are unused: the land comes from heightAt()
const CAMY = 2.6;                   // the eye above the rail
const SEA = -4;                     // sea level: the line runs on a bank a few metres above the shore
const LANE_D = 24;                  // the farm lane and town street along the line, dead level

// ---------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------
const sq = (v) => v * v;
const h01 = (a, b, c) => hashInts(a, b, c) / 4294967296;
function hourOf(ctx) { const h = ctx.hour != null ? ctx.hour : 12; return ((h % 24) + 24) % 24; }
// lit from the start of the dusk slot until the end of the dawn one
function isNight(ctx) { const h = hourOf(ctx); return h < 6.9 || h > 18.9; }
function litShare(ctx) { if (!isNight(ctx)) return 0; const h = hourOf(ctx); return h > 0.5 && h < 5 ? 0.12 : 0.4; }
function cget(map, key, make) {
  let v = map.get(key);
  if (v === undefined) { v = make(); if (map.size > 20000) map.clear(); map.set(key, v); }
  return v;
}
// Rotation whose columns are the unit vectors X, Y, Z (local x -> X, y -> Y, z -> Z), as [x, y, z, w].
function quatBasis(m00, m10, m20, m01, m11, m21, m02, m12, m22) {
  const tr = m00 + m11 + m22;
  if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); return [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s]; }
  if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); return [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
  if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); return [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s]; }
  const s = 2 * Math.sqrt(1 + m22 - m00 - m11); return [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s];
}
// A rotation taking local x to u and local y to (v made perpendicular to u); local z = u x v.
function quatUV(ux, uy, uz, vx, vy, vz) {
  let l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
  const dt = ux * vx + uy * vy + uz * vz;
  vx -= dt * ux; vy -= dt * uy; vz -= dt * uz;
  l = Math.hypot(vx, vy, vz) || 1; vx /= l; vy /= l; vz /= l;
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  return quatBasis(ux, uy, uz, vx, vy, vz, nx, ny, nz);
}
// Tone for a vertical face with outward normal (nx, nz) in splat space: front, sunlit (-x) end and
// shaded (+x) end clearly different, so the corners read in motion.
function faceTone(c, nx, nz) {
  const k = 0.6 + 0.26 * Math.max(0, nz) + 0.42 * Math.max(0, -nx) - 0.06 * Math.max(0, nx) + 0.1 * Math.max(0, -nz);
  return [c[0] * k, c[1] * k, c[2] * k];
}
// An emitter that tags every splat with one motion class: MOVE.FLASH for people and animals (they
// brighten on the beat), MOVE.RIDE for a cyclist and the bicycle under them (carried along the line:
// see rideCell), MOVE.STILL for the carts and the portable shrine drawn with the figures' helpers.
function moveOut(out, move) {
  const cache = out.moveOuts || (out.moveOuts = {});
  if (cache[move]) return cache[move];
  const b = (x, y, z, sx, sy, sz, r, g, bb, o, qx, qy, qz, qw, k) => out(x, y, z, sx, sy, sz, r, g, bb, o, qx, qy, qz, qw, k, move);
  b.due = out.due; b.density = out.density; b.detailK = out.detailK; b.ctx = out.ctx; b.left = out.left;
  b.q = (x, y, z, sx, sy, sz, c, o, q, kind) => b(x, y, z, sx, sy, sz, c[0], c[1], c[2], o, q ? q[0] : 0, q ? q[1] : 0, q ? q[2] : 0, q ? q[3] : 1, kind);
  cache[move] = b;
  return b;
}
// A thin straight member with a motion class (kit.js strut() has none).
// Rotation taking +x along (vx, vy, vz), any length.
function quatDir(vx, vy, vz) { const l = Math.hypot(vx, vy, vz) || 1; return quatXTo(vx / l, vy / l, vz / l); }
function strutM(out, ax, ay, az, bx, by, bz, r, c, n, kind, move, alpha = 1) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz) || 1e-6;
  const q = quatXTo(dx / len, dy / len, dz / len), sl = (len / n) * 0.45;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    out(ax + dx * t, ay + dy * t, az + dz * t, Math.max(sl, r), r, r, c[0], c[1], c[2], alpha, q[0], q[1], q[2], q[3], kind, move);
  }
}
const inX = (ctx, wx, m) => wx > ctx.x0 - m && wx < ctx.x0 + ctx.length + m;
const inD = (d, lo, hi) => d >= lo && d < hi;

// ---------------------------------------------------------------------------------------------
// World layout (pure functions of world x and distance, cached per world seed)
// ---------------------------------------------------------------------------------------------
const TER0 = 31, TER1 = 175;          // the terraces climb from here to about here (metres out)
const worlds = new Map();
function world(ctx) {
  const ws = worldSeed(ctx);
  let W = worlds.get(ws);
  if (W) return W;
  W = { ws, fujis: new Map(), groups: new Map(), misc: new Map(), m: {}, sw: { wx: NaN, w: [0, 0, 0, 0], k: 0, s: 0, a: NaN, b: NaN, kp: 0, kn: 0 } };
  W.H = (wx, d) => heightAt(W, wx, d);
  W.terr = { height: W.H, stretch: ctx.terrain.stretch, shape: ctx.terrain.shape };
  // The terrace rows: the riser of row k stands D metres out (before the wave along the line,
  // terrWave), its floor y metres above the bank. Each row a little wider and each step a little
  // different, as hand-built terraces are.
  const rows = [];
  let D = TER0, y = 0.55;
  for (let k = 0; D < TER1; k++) {
    rows.push({ D, y, k });
    D += 6 + 0.045 * D + 3 * h01(ws, 601, k);
    y += 0.75 + 0.4 * h01(ws, 602, k);
  }
  W.trows = rows; W.tD = new Float64Array(rows.map((q) => q.D)); W.tEnd = D; W.tTop = rows[rows.length - 1].y;
  worlds.set(ws, W);
  if (worlds.size > 6) worlds.delete(worlds.keys().next().value);
  return W;
}
// A copy of ctx standing on this biome's terrain; every kit call must get this one.
function local(ctx) { const W = world(ctx); return [{ ...ctx, terrain: W.terr }, W]; }
// A cached world site (numeric index i) of one type.
function site(W, type, i, make) {
  const m = W.m[type] || (W.m[type] = new Map());
  let v = m.get(i);
  if (v === undefined) { v = make(); if (m.size > 20000) m.clear(); m.set(i, v); }
  return v;
}

// --- sections: the line runs through stretches of four kinds -------------------------------------
// Boundaries every SECL metres or so (each moved by up to SECJ / 2), so a section is 1.2 to 2.8 km
// (43 to 100 s at the train's pace: three or four kinds of country pass in one song).
// The kinds are dealt in runs of four, a shuffled hand of all four each time (and the first of a
// hand never repeats the last of the one before), so every kind comes round within about 8 km.
// The land blends from one kind into the next over 2 * TW metres.
const K = { VALLEY: 0, TERRACE: 1, COAST: 2, TOWN: 3 };
const SECL = 2000, SECJ = 800, TW = 220;
function hand(W, b) {
  return site(W, 'hand', b, () => {
    const r = makeRng(hashInts(W.ws, 701, b)), p = [0, 1, 2, 3];
    for (let i = 3; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = p[i]; p[i] = p[j]; p[j] = t; }
    return p;
  });
}
function kindOf(W, s) {
  const b = Math.floor(s / 4), i = s - 4 * b, p = hand(W, b);
  if (p[0] === hand(W, b - 1)[3] && i < 2) return p[1 - i];
  return p[i];
}
function bnd(W, s) { return s * SECL + (h01(W.ws, 703, s) - 0.5) * SECJ; }
// The section at world x and the weights of the four kinds there (a reused object: copy what you need
// before the next call).
function secAt(W, wx) {
  const o = W.sw;
  if (o.wx === wx) return o;
  o.wx = wx;
  // (the last section found is kept: nearly every call falls in it)
  if (!(wx >= o.a && wx < o.b)) {
    let s = Math.floor(wx / SECL);
    if (wx < bnd(W, s)) s--; else if (wx >= bnd(W, s + 1)) s++;
    o.s = s; o.a = bnd(W, s); o.b = bnd(W, s + 1); o.k = kindOf(W, s); o.kp = kindOf(W, s - 1); o.kn = kindOf(W, s + 1);
  }
  const a = o.a, b = o.b, k = o.k, w = o.w;
  w[0] = w[1] = w[2] = w[3] = 0;
  if (wx - a < TW) { const t = smooth(-TW, TW, wx - a); w[k] += t; w[o.kp] += 1 - t; }
  else if (b - wx < TW) { const t = smooth(-TW, TW, b - wx); w[k] += t; w[o.kn] += 1 - t; }
  else w[k] = 1;
  return o;
}
// The weight of one kind at world x.
function wOf(W, wx, kind) { return secAt(W, wx).w[kind]; }
// The dominant kind at world x.
function kindAt(W, wx) { const w = secAt(W, wx).w; let k = 0; for (let i = 1; i < 4; i++) if (w[i] > w[k]) k = i; return k; }
// The kind that covers the ground at (wx, d): in a blend, patches of the one and the other (a mottle
// from world noise), so the land changes over the blend's width and not along one straight seam.
function kindDither(W, wx, d) {
  const w = secAt(W, wx).w;
  let t = noise2(wx / 28, d / 22, W.ws + 705) * 0.7 + 0.3 * noise2(wx / 7, d / 6, W.ws + 706), a = 0;
  t = clamp((t - 0.5) * 1.6 + 0.5, 0.001, 0.999);
  for (let k = 0; k < 4; k++) { a += w[k]; if (t < a) return k; }
  return 3;
}
// Is the whole reach [wx - m, wx + m] of this kind (no blend)?
function pure(W, wx, kind, m = 0) { return wOf(W, wx - m, kind) > 0.999 && wOf(W, wx + m, kind) > 0.999 && wOf(W, wx, kind) > 0.999; }

// The season of a stretch: 0 spring (cherry in flower, paddies flooded), 1 summer, 2 autumn (maples).
function seasonAt(W, wx) { const n = noise1(wx / 6500, W.ws + 61); return n < 0.43 ? 0 : n < 0.58 ? 1 : 2; }

// --- the cedar valley ---------------------------------------------------------------------------
// The foot of the hillside, 60-160 m out; the hillside climbs 100-300 m over the next 230-340 m.
function valleyFoot(W, wx) { return 58 + 72 * noise1(wx / 560, W.ws + 21) + 26 * noise1(wx / 150, W.ws + 22); }
// Side valleys: every 620 m or so a valley cuts back into the hills, a floor 40-80 m wide widening as
// it goes, rising gently; through it the far ridges and the mountain show.
const GAPC = 500;
function gapSite(W, i) {
  return site(W, 'gap', i, () => {
    const r = makeRng(hashInts(W.ws, 621, i));
    if (r() > 0.95) return null;
    return { i, gx: (i + 0.3 + 0.4 * r()) * GAPC, wg: 46 + 42 * r(), bridge: r() < 0.6, seed: hashInts(W.ws, 622, i) };
  });
}
function gapAt(W, wx, d, d0) {
  const i0 = Math.floor(wx / GAPC);
  let g = 0;
  for (let i = i0 - 1; i <= i0 + 1; i++) {
    const G = gapSite(W, i);
    if (!G) continue;
    const e = Math.abs(wx - G.gx) / (G.wg + 0.42 * Math.max(0, d - d0 + 20));
    if (e < 1.25) g = Math.max(g, smooth(1.25, 0.55, e));
  }
  return g;
}
function valleyH(W, wx, d, d0) {
  if (d < d0 - 2) return 0;
  const run = 230 + 110 * noise1(wx / 700, W.ws + 23);
  const Hv = Math.min(0.85 * run, 100 + 210 * noise1(wx / 1100, W.ws + 24));
  const u = (d - d0) / run;
  const p = u <= 0 ? 0 : u < 1 ? u * u * (3 - 2 * u) : Math.min(1.5, 1 + 0.3 * (u - 1));
  // spurs and gullies down the face
  const h = Hv * p * (0.78 + 0.44 * noise2(wx / 150, d / 120, W.ws + 25));
  const g = gapAt(W, wx, d, d0);
  if (g <= 0) return h;
  const fl = 0.07 * Math.max(0, d - d0);
  return h + (Math.min(h, fl) - h) * g;
}
// The stream along the valley floor, between the line and the foot of the hill, and its tributary
// down the middle of each side valley.
function streamD(W, wx, d0) { return 33 + 0.3 * (d0 - 58) + 5 * noise1(wx / 90, W.ws + 26); }
function streamW(W, wx) { return 4 + 4 * noise1(wx / 300, W.ws + 27); }
function sideX(G, d) { return G.gx + 9 * (noise1(d / 55, G.seed & 0xffff) - 0.5); }
// How deep the streams cut here (0 outside them); STR.water is 1 on the water itself.
const STR = { water: 0, side: null };
function streamCut(W, wx, d, d0) {
  STR.water = 0; STR.side = null;
  const sd = streamD(W, wx, d0), sw = streamW(W, wx);
  const s = Math.abs(d - sd) - sw / 2;
  let c = 0;
  if (s < 1.6) { c = s < 0 ? 0.45 : 0.45 * (1 - s / 1.6); if (s < 0) STR.water = 1; }
  if (d > sd + sw / 2 - 1 && d < d0 + 700) {
    const i0 = Math.floor(wx / GAPC);
    for (let i = i0 - 1; i <= i0 + 1; i++) {
      const G = gapSite(W, i);
      if (!G || Math.abs(wx - G.gx) > 12) continue;
      const hw = 1.3 + 0.004 * d, e = Math.abs(wx - sideX(G, d)) - hw;
      if (e < 1.4) { const v = e < 0 ? 0.4 : 0.4 * (1 - e / 1.4); if (v > c) { c = v; STR.side = G; } if (e < 0) STR.water = 1; }
    }
  }
  return c;
}

// --- the terraces and the tea hills ---------------------------------------------------------------
function terrWave(W, wx) { return 8 * noise1(wx / 120, W.ws + 31) - 4; }
function rowIdx(W, dd) {
  const a = W.tD;
  let lo = 0, hi = a.length - 1;
  if (dd < a[0]) return 0;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (a[m] <= dd) lo = m; else hi = m - 1; }
  return lo;
}
// Round tea hills, one chance every 440 m, 34-84 m high, their foot 75 m or more out.
const THC = 440;
function teaHill(W, i) {
  return site(W, 'tea', i, () => {
    const r = makeRng(hashInts(W.ws, 611, i));
    if (r() < 0.12) return null;
    const rx = 105 + 90 * r(), rd = 80 + 60 * r(), Hh = 34 + 50 * r();
    const wx = (i + 0.25 + 0.5 * r()) * THC, dc = Math.max(150 + 110 * r(), rd + 78);
    return { i, wx, dc, rx, rd, Hh, wood: r() < 0.4, seed: hashInts(W.ws, 612, i) };
  });
}
function hillBump(h, wx, d) { const ex = (wx - h.wx) / h.rx, ed = (d - h.dc) / h.rd, k = 1 - ex * ex - ed * ed; return k <= 0 ? 0 : h.Hh * k * k * (3 - 2 * k); }
// the height fraction on a hill -> how far out (0..1 of its radii) that contour lies
function hillContour(f) { const k = 0.5 - Math.sin(Math.asin(clamp(1 - 2 * f, -1, 1)) / 3); return Math.sqrt(Math.max(0, 1 - k)); }
const TB = { h: 0, hill: null };
function teaBump(W, wx, d) {
  TB.h = 0; TB.hill = null;
  if (d < 70) return TB;
  const i0 = Math.floor(wx / THC);
  for (let i = i0 - 1; i <= i0 + 1; i++) {
    const h = teaHill(W, i);
    if (!h) continue;
    const v = hillBump(h, wx, d);
    if (v > TB.h) { TB.h = v; TB.hill = h; }
  }
  return TB;
}
// The terraced slope: flat floors, each behind a riser 0.7 m deep; under a tea hill the steps are
// smoothed away into the hill.
function terraceH(W, wx, d) {
  const b = teaBump(W, wx, d).h;
  const dd = d - terrWave(W, wx);
  let st, sm;
  if (dd < TER0) st = sm = 0;
  else if (dd >= W.tEnd) st = sm = W.tTop + 0.07 * (dd - W.tEnd);
  else {
    const k = rowIdx(W, dd), q = W.trows[k], py = k > 0 ? W.trows[k - 1].y : 0;
    st = lerp(py, q.y, smooth(q.D, q.D + 0.7, dd));
    const nq = W.trows[k + 1];
    sm = nq ? lerp(q.y, nq.y, (dd - q.D) / (nq.D - q.D)) : q.y + 0.07 * (dd - q.D);
  }
  return (b > 0 ? lerp(st, sm, smooth(0, 3, b)) : st) + b;
}

// --- the coast ----------------------------------------------------------------------------------
// The shore 45-90 m out; beyond it the sea to the horizon. One fishing harbour in most coast
// sections: there the shore is a straight quay and a breakwater shelters the boats.
function harbourOf(W, s) {
  return site(W, 'harb', s, () => {
    if (kindOf(W, s) !== K.COAST) return null;
    const r = makeRng(hashInts(W.ws, 711, s));
    if (r() < 0.15) return null;
    const a = bnd(W, s), b = bnd(W, s + 1);
    const hx = a + (b - a) * (0.38 + 0.24 * r());   // (the quay and its boats clear of the blends at both ends)
    return { s, hx, qd: 42 + 6 * r(), db: 130 + 40 * r(), len: 200 + 80 * r(), seed: hashInts(W.ws, 712, s) };
  });
}
function harbourNear(W, wx) {
  const s0 = Math.floor(wx / SECL);
  for (let s = s0 - 1; s <= s0 + 1; s++) { const h = harbourOf(W, s); if (h && Math.abs(wx - h.hx) < 260) return h; }
  return null;
}
function shoreD(W, wx) {
  let ds = 30 + 32 * noise1(wx / 480, W.ws + 41) + 8 * noise1(wx / 90, W.ws + 42);
  const h = harbourNear(W, wx);
  if (h) ds = lerp(ds, h.qd, smooth(250, 170, Math.abs(wx - h.hx)));
  return ds;
}
// relative to the bank (-1.2): a rough rocky slope down to the water, then the sea bed
function coastH(W, wx, d) {
  const ds = shoreD(W, wx);
  if (d < ds) return lerp(0.1, SEA + 1.6, smooth(ds - 20, ds, d)) + 0.5 * (noise2(wx / 9, d / 7, W.ws + 43) - 0.5) * smooth(ds - 26, ds - 4, d);
  return SEA + 1.2 - 0.9 - 5 * smooth(ds, ds + 90, d);
}

// --- the land behind every land section: wooded ridges receding to the far band ------------------
function backH(W, wx, d) {
  if (d < 260) return 0;
  const n = noise2(wx / 1500, d / 1200, W.ws + 51), rr = 1 - Math.abs(2 * n - 1);
  const a = 0.25 + 0.75 * (0.62 * rr * rr + 0.38 * noise2(wx / 520, d / 480, W.ws + 52));
  return a * Math.min(0.12 * d, 640) * smooth(260, 900, d);
}

// ---------------------------------------------------------------------------------------------
// Terrain
//   0 .. 8 m      ballast and a small cutting
//   LANE_D        a dead-level lane in every land section (cyclists ride it)
//   valley        the hillside from 60-160 m, side valleys, streams
//   terraces      steps from 31 m, tea hills from 75 m
//   coast         the shore, then the sea to the horizon
//   town          flat to 420 m
//   beyond        ridges (backH) to the far band
// ---------------------------------------------------------------------------------------------
function heightAt(W, wx, d) {
  const h = -1.2 * clamp((d - 2) / 6, 0, 1);
  if (d < 8) return h;
  const S = secAt(W, wx);
  const w0 = S.w[0], w1 = S.w[1], w2 = S.w[2], w3 = S.w[3];
  const bk = d > 260 && w2 < 1 ? backH(W, wx, d) : 0;
  let rel = 0;
  if (w0 > 0) { const d0 = valleyFoot(W, wx); rel += w0 * (Math.max(valleyH(W, wx, d, d0), bk) - streamCut(W, wx, d, d0)); }
  if (w1 > 0) rel += w1 * Math.max(terraceH(W, wx, d), bk);
  if (w3 > 0) rel += w3 * bk * smooth(420, 800, d);
  if (w2 < 1 && d > 34) rel += (1 - w2) * (noise2(wx / 300, d / 300, W.ws + 11) - 0.5) * 1.6 * clamp((d - 34) / 60, 0, 1);
  if (w2 > 0) rel += w2 * coastH(W, wx, d);
  return h + rel;
}

// ---------------------------------------------------------------------------------------------
// Surfaces: what covers the ground at a world point. Returns a reused object.
// ---------------------------------------------------------------------------------------------
const T = { BANK: 0, LANE: 1, STREAM: 2, SEA: 3, SHORE: 4, FLOOR: 5, WOOD: 6, TERR: 7, TEA: 8, TOWN: 9, FIELD: 10, QUAY: 11, STEPS: 12 };
const SURF = { t: 0, y: 0, k: 0, hh: 0, hill: null, row: -1, d0: 0, bk: 0 };
const TOWN_D = 330;
function surface(W, wx, d) {
  const S = SURF;
  const y = W.H(wx, d);
  S.y = y; S.hill = null; S.row = -1; S.hh = 0; S.bk = 0;
  if (d < 8) { S.t = T.BANK; S.k = kindAt(W, wx); return S; }
  if (y < SEA - 0.02) { S.t = T.SEA; S.y = SEA; S.k = K.COAST; return S; }
  const sc = secAt(W, wx), wc = sc.w[2];
  const k = kindDither(W, wx, d);
  S.k = k;
  if (wc > 0.3) {
    const h = harbourNear(W, wx), ds = shoreD(W, wx);
    if (h && d > 10 && d < ds + 1 && Math.abs(wx - h.hx) < 200) { S.t = T.QUAY; return S; }
    if (d > ds - 7 && y < SEA + 2.5) { S.t = T.SHORE; return S; }
  }
  if (wc < 0.5 && Math.abs(d - LANE_D) < 1.9) { S.t = T.LANE; return S; }
  const bk = d > 260 ? backH(W, wx, d) : 0;
  S.bk = bk;
  if (k === K.VALLEY) {
    const d0 = valleyFoot(W, wx);
    S.d0 = d0;
    streamCut(W, wx, d, d0);
    if (STR.water) { S.t = T.STREAM; S.y = Math.min(y, W.H(wx, d) + 0.05); return S; }
    S.hh = Math.max(valleyH(W, wx, d, d0), bk);
    S.t = S.hh > 3 ? T.WOOD : T.FLOOR;
    if (d > d0 - 6 && d < d0 + 280 && onStair(W, wx, d)) S.t = T.STEPS;
    return S;
  }
  if (k === K.TERRACE) {
    const tb = teaBump(W, wx, d);
    if (tb.h > 1.2) { S.hill = tb.hill; S.hh = tb.h; S.t = tb.hill.wood && tb.h > tb.hill.Hh * 0.6 ? T.WOOD : T.TEA; return S; }
    const dd = d - terrWave(W, wx);
    if ((bk > 5 && dd > W.tEnd) || dd > W.tEnd + 110) { S.hh = Math.max(bk, y); S.t = T.WOOD; return S; }
    if (dd >= TER0 && dd < W.tEnd) { S.t = T.TERR; S.row = rowIdx(W, dd); return S; }
    S.t = dd < TER0 ? T.FLOOR : T.FIELD;
    return S;
  }
  if (k === K.TOWN) {
    if (bk * smooth(420, 800, d) > 5) { S.hh = bk; S.t = T.WOOD; return S; }
    S.t = d < TOWN_D ? T.TOWN : T.FIELD;
    return S;
  }
  // the coast's land: a grassy bank above the rocks, woods on the headlands
  if (bk > 5 || y > 5) { S.hh = Math.max(bk, y); S.t = T.WOOD; return S; }
  S.t = T.FLOOR;
  return S;
}

// A terrace row's field at world x: rows are cut into fields 30-80 m long, each flooded, planted,
// ripe or bare by the season.
const RP = { WATER: 0, YOUNG: 1, RICE: 2, GOLD: 3, STUBBLE: 4, VEG: 5 };
function terrField(W, k, wx) {
  const L = 30 + 50 * h01(W.ws, 631, k), off = 97 * k;
  const j = Math.floor((wx + off) / L);
  return site(W, 'tf', k * 100003 + j, () => {
    const r = makeRng(hashInts(W.ws, 632, k, j));
    const se = seasonAt(W, j * L - off), u = r();
    const t = u < 0.08 ? RP.VEG : se === 0 ? (u < 0.7 ? RP.WATER : RP.YOUNG) : se === 1 ? (u < 0.2 ? RP.WATER : u < 0.5 ? RP.YOUNG : RP.RICE) : (u < 0.55 ? RP.GOLD : u < 0.8 ? RP.STUBBLE : RP.RICE);
    return { t, tone: 0.92 + 0.16 * r(), x0: j * L - off, L };
  });
}
// The valley floor's small fields: 18-34 m along the line, 9-14 m deep, each flooded, green, ripe or
// in vegetables by the season, with a bund round it.
function floorField(W, wx, d, rng) {
  const FL = 26, FD = 11.5;
  const i = Math.floor(wx / FL), j = Math.floor((d - 30) / FD);
  const h = hashInts(W.ws, 641, i, j), u = (h & 1023) / 1023, ex = wx - i * FL, ed = d - 30 - j * FD;
  if (ex < 0.7 || ex > FL - 0.7 || ed < 0.5 || ed > FD - 0.5) return jitter(rng() < 0.5 ? C.bund : C.bundLit, rng, 0.1);
  const se = seasonAt(W, wx);
  const c = u < 0.12 ? (Math.sin(wx * 2.2) > 0 ? C.veg : C.soil) : se === 0 ? (u < 0.65 ? waterColor(W, wx, d, rng) : C.youngRice) : se === 1 ? (u < 0.25 ? C.youngRice : C.rice) : (u < 0.6 ? C.riceGold : u < 0.85 ? mix3(C.soil, C.riceGold, 0.35) : C.rice);
  return jitter(c, rng, 0.06);
}
function waterColor(W, wx, d, rng) {
  // a pale sky mirror, darker where it reflects the hills behind
  const st = noise2(wx / 30, d / 6, W.ws + 525);
  return jitter(mix3(C.water, C.waterDull, 0.25 + 0.4 * st), rng, 0.03);
}
// Sea: dark blue-green near the shore, paler toward the horizon as it takes the sky, with long swell
// bands and a broken glitter along x (lines along the line survive the blur and read as water).
function seaColor(W, wx, d, rng) {
  const f = smooth(60, 2500, d);
  let c = f < 0.5 ? mix3(C.seaNear, C.seaMid, f * 2) : mix3(C.seaMid, C.seaFar, (f - 0.5) * 2);
  const sw = noise2(wx / (60 + 0.4 * d), d / (3 + 0.012 * d), W.ws + 541);
  c = mix3(c, mul3(c, 0.72), smooth(0.55, 0.8, sw));
  const gl = noise2(wx / (25 + 0.2 * d), d / (1.5 + 0.008 * d), W.ws + 542);
  if (gl > 0.74) c = mix3(c, C.glint, (gl - 0.74) * 2.4 * (0.4 + 0.6 * f));
  return jitter(c, rng, 0.03);
}
function surfColor(W, S, wx, d, rng) {
  switch (S.t) {
    case T.BANK: return jitter(S.k === K.COAST ? mix3(C.grass, C.grassDry, 0.5) : C.grass, rng, 0.15);
    case T.LANE: return jitter(S.k === K.TOWN ? C.street : C.lane, rng, 0.05);
    case T.STREAM: {
      const st = noise2(wx / 20, d / 2, W.ws + 611);
      return jitter(mix3(C.stream, C.streamLit, smooth(0.55, 0.85, st) * 0.8), rng, 0.04);
    }
    case T.SEA: return seaColor(W, wx, d, rng);
    case T.SHORE: return jitter(noise2(wx / 6, d / 4, W.ws + 543) > 0.55 ? C.pebble : C.shoreRock, rng, 0.15);
    case T.QUAY: return jitter(Math.abs(d - LANE_D - 6) < 3 ? C.street : C.concreteSea, rng, 0.06);
    case T.WOOD: return jitter(mix3(C.floor, C.woodFloor, noise2(wx / 9, d / 9, W.ws + 614)), rng, 0.15);
    // (under the clipped rows: the fill's big discs hide half of them from in front, so the ground
    // carries the corduroy itself, a dark and a lit green by turns up the hill's contours)
    case T.TEA: return jitter(S.hill && (Math.floor(S.hh / 2.4) & 1) ? mix3(C.teaRow, C.teaLit, 0.3) : mul3(C.teaRow, 0.62), rng, 0.07);
    case T.STEPS: return jitter(Math.floor(d / 0.8) % 2 ? mul3(C.stone, 1.3) : mul3(C.stone, 0.75), rng, 0.05);
    case T.TOWN: {
      // the cross street at the start of each block, running back from the line; yards, gravel and
      // gardens between the houses
      const bx = wx - Math.floor(wx / TBC) * TBC;
      if (bx < 6.5) return jitter(Math.abs(bx - 3.25) > 2.9 ? C.roadLine : C.road, rng, 0.04);
      const g = noise2(wx / 13, d / 9, W.ws + 811);
      return jitter(g > 0.58 ? C.garden : g < 0.35 ? C.gravel : C.yard, rng, 0.08);
    }
    case T.TERR: {
      const f = terrField(W, S.row, wx);
      let c;
      if (f.t === RP.WATER) c = waterColor(W, wx, d, rng);
      else if (f.t === RP.YOUNG) c = rng() < 0.55 ? jitter(C.youngRice, rng, 0.12) : waterColor(W, wx, d, rng);
      else if (f.t === RP.RICE) c = mul3(C.rice, 0.92 + 0.16 * noise2(wx / 3, d / 3, W.ws + 526));
      else if (f.t === RP.GOLD) c = mul3(C.riceGold, 0.9 + 0.2 * noise2(wx / 3, d / 3, W.ws + 527));
      else if (f.t === RP.STUBBLE) c = mix3(C.soil, C.riceGold, 0.35);
      else c = Math.sin(wx * 2.2) > 0 ? C.veg : C.soil;
      return jitter(mul3(c, f.tone), rng, 0.05);
    }
    case T.FIELD: {
      const se = seasonAt(W, wx), n = noise2(wx / 45, d / 30, W.ws + 528);
      const c = se === 0 ? (n < 0.5 ? waterColor(W, wx, d, rng) : C.youngRice) : se === 1 ? mix3(C.rice, C.youngRice, n) : mix3(C.riceGold, C.soil, smooth(0.5, 0.7, n));
      return jitter(c, rng, 0.08);
    }
    case T.FLOOR: if (S.k === K.VALLEY || S.k === K.TERRACE) return floorField(W, wx, d, rng);
      if (S.k === K.COAST) {
        // the coast's bank: rough grass, dry patches, dark scrub and bare sand
        // (in drifts lying along the line, which keep their shape under the train's speed; round
        // patches 14 m across, near black, passed the window as dark blots on a lawn)
        const n = noise2(wx / 30, d / 4.5, W.ws + 545), m = noise2(wx / 4, d / 3, W.ws + 546);
        return jitter(n > 0.64 ? mix3([0.19, 0.29, 0.12], [0.25, 0.34, 0.14], m) : n < 0.32 ? mix3(C.sand, C.grassDry, m) : mix3(C.grass, C.grassDry, m), rng, 0.1);
      }
    // falls through
    default: {
      const n = noise2(wx / 40, d / 25, W.ws + 529);
      return jitter(mix3(C.grass, n > 0.6 ? C.youngRice : C.grassDry, 0.4 * n), rng, 0.1);
    }
  }
}

// The ground fill: one disc per sample lying in the surface and stretched along the slope by
// sqrt(1 + slope^2), so it covers its share of the map however steep the face (a steep face gets
// few samples by area, and an unstretched disc there leaves a hole showing the underlay).
//   opts: n, dNear, dFar, power, cover, minR, maxR, tuft (d below which open ground is tufty)
function* fillSurface(ctx, out, W, opts = {}) {
  out.limit = Infinity;
  const n = Math.floor(opts.n != null ? opts.n : out.left());
  if (n <= 0) return;
  const rng = ctx.rng;
  const dn = opts.dNear != null ? opts.dNear : ctx.zNear, df = opts.dFar != null ? opts.dFar : ctx.zFar;
  const L = ctx.length;
  const p = opts.power != null ? opts.power : 1.5, cover = opts.cover || 3;
  const minR = opts.minR || 0.0015, maxR = opts.maxR || 0.08;
  const a1 = 1 - p;
  const A = Math.pow(dn, a1), B = Math.pow(df, a1), Z = (B - A) / a1;
  for (let i = 0; i < n; i++) {
    const d = Math.pow(A + ((i + rng()) / n) * (B - A), 1 / a1);
    const x = rng() * L, wx = ctx.x0 + x;
    const S = surface(W, wx, d);
    const dens = (n * Math.pow(d, -p) / Z) / L;
    const r = clamp(Math.sqrt(cover / (Math.PI * dens)), minR * d, maxR * d);
    let c = surfColor(W, S, wx, d, rng);
    const t = S.t;
    let water = t === T.SEA || t === T.STREAM;
    if (t === T.TERR) { const f = terrField(W, S.row, wx); water = f.t === RP.WATER; }
    if (water) {
      // (long along the line: the glitter and the swell are lines along x)
      out(x, S.y, -d, r * 1.6, r * 0.03, r * 0.7, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.GROUND);
    } else if (t === T.FIELD || t === T.TOWN || t === T.LANE || t === T.QUAY || t === T.TERR || (t === T.FLOOR && S.k !== K.COAST)) {
      // (level ground: a flat disc, no slope to find)
      const ax = 0.85 + 0.3 * rng();
      const tuft = opts.tuft && d < opts.tuft && t === T.FLOOR ? 1 - d / opts.tuft : 0;
      const lift = t === T.FIELD || t === T.TERR ? 0.12 : 0;
      out(x, S.y + 0.04 + lift + tuft * r * 0.4 * rng(), -d, r * ax, r * (0.12 + 0.3 * tuft), r * (2 - ax), c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.GROUND);
    } else {
      const e = Math.max(0.6, r * 0.8), y0 = S.y;
      const hx = (W.H(wx + e, d) - y0) / e, hd = (W.H(wx, d + e) - y0) / e;
      const nn = norm3(-hx, 1, hd);
      c = shade(c, nn[0], nn[1], nn[2], 0.62, 0.5);
      const q = quatUpTo(nn[0], nn[1], nn[2]);
      const ax = 0.85 + 0.3 * rng();
      const tuft = opts.tuft && d < opts.tuft && (t === T.BANK || t === T.FLOOR) ? 1 - d / opts.tuft : 0;
      const sx = r * ax * Math.sqrt(1 + hx * hx), sz = r * (2 - ax) * Math.sqrt(1 + hd * hd);
      const lift = t === T.FIELD || t === T.TERR ? 0.12 : 0;
      out(x, y0 + 0.04 + lift + tuft * r * 0.4 * rng(), -d, sx, r * (0.12 + 0.3 * tuft), sz, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], KIND.GROUND);
    }
    if (out.due()) yield;
  }
}

// Dense ground strip for the trackside.
function* fillStrip(ctx, out, W, n, dn, df, color, lift = 0, round = 0.12) {
  const rng = ctx.rng;
  const area = ctx.length * (df - dn);
  const r = Math.sqrt((4 * area) / (Math.PI * Math.max(1, n)));
  for (let i = 0; i < n; i++) {
    const x = rng() * ctx.length, d = dn + rng() * (df - dn);
    const c = color(ctx.x0 + x, d, rng);
    const y = W.H(ctx.x0 + x, d);
    out(x, y + lift * rng() + 0.02, -d, r * (0.8 + 0.5 * rng()), r * round, r * 0.6, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.GROUND);
    if (out.due()) yield;
  }
}

// What stands behind a nearer skyline (as autumn.js): per column of 50 m, the highest elevation seen
// so far going out, along the ray square to the line and along rays 36 degrees either side (the
// window sees every point from all of them as the train goes by). hidden(x, d, y): is a point at
// (chunk x, d, y) behind the land in front of it along all three?
function skyline(ctx, W, dn, df) {
  const memo = ctx._sky || (ctx._sky = new Map()), key = dn + ':' + df;
  if (memo.has(key)) return memo.get(key);
  const OX = 50, US = [-0.72, 0, 0.72], M = 0.72 * df, ds = [];
  for (let dd = dn; dd < df; dd *= 1.08) ds.push(dd);
  const nc = Math.ceil((ctx.length + 2 * M) / OX) + 1;
  const tabs = US.map((u) => {
    const cols = [];
    for (let c = 0; c < nc; c++) {
      const sx = ctx.x0 - M + c * OX, run = new Float32Array(ds.length);
      let m = -1;
      for (let k = 0; k < ds.length; k++) {
        const h = W.H(sx + u * ds[k], ds[k]);
        run[k] = m;
        // (trees stand on the land: about 12 m of canopy over the woods)
        m = Math.max(m, ((h > SEA + 0.5 ? h + (h > 6 ? 12 : 2) : SEA) - CAMY) / ds[k]);
      }
      cols.push(run);
    }
    return cols;
  });
  const lk = Math.log(1.08);
  const fn = (x, d, y) => {
    const k = clamp(Math.floor(Math.log(d / dn) / lk) - 1, 0, ds.length - 1), a = (y - CAMY) / d + 0.004;
    for (let i = 0; i < US.length; i++) {
      const run = tabs[i][clamp(Math.round((x - US[i] * d + M) / OX), 0, nc - 1)];
      if (a >= run[k]) return false;
    }
    return true;
  };
  memo.set(key, fn);
  return fn;
}

// ---------------------------------------------------------------------------------------------
// THE WOODS AS CROWNS. Every wooded hillside is clothed in separate crowns on a world grid: rows
// stepping out from the line, each row's cells as wide as a crown at that distance is to stay at
// least a few pixels across (CROWN_MIN, d * kd). Where the slope climbs faster than a row is deep,
// a cell takes two or three crowns one above the other, so a face seen square on stays covered.
// Each crown is its kind's shape: a sugi cedar a narrow dark spire in tiers, a broadleaf a rounded
// dome, bamboo a feathery leaning plume, a maple or a cherry a dome in the season's colour. Each
// answers the beat in its tree's grove group: cedars and pines 0 or 2, the rest 1 or 3, the one or
// the other by a checkerboard on the grid, so neighbours of a kind alternate.
// ---------------------------------------------------------------------------------------------
const SP = { CEDAR: 0, BROAD: 1, MAPLE: 2, CHERRY: 3, BAMBOO: 4, PINE: 5, GINKGO: 6 };
const CROWN = {
  [SP.CEDAR]: [[[0.11, 0.19, 0.13], [0.04, 0.09, 0.07]], [[0.13, 0.21, 0.12], [0.05, 0.1, 0.06]]],
  [SP.BROAD]: [[[0.18, 0.28, 0.11], [0.08, 0.15, 0.07]], [[0.15, 0.25, 0.12], [0.06, 0.13, 0.07]], [[0.22, 0.31, 0.12], [0.1, 0.17, 0.07]]],
  [SP.PINE]: [[[0.15, 0.23, 0.12], [0.06, 0.11, 0.07]]],
  [SP.BAMBOO]: [[[0.44, 0.56, 0.2], [0.24, 0.36, 0.12]]],
};
const MAPLES = [
  [[[0.4, 0.54, 0.16], [0.28, 0.4, 0.11]], [[0.6, 0.16, 0.12], [0.46, 0.1, 0.09]]],                         // spring: fresh green, or a red-leaved maple
  [[[0.56, 0.12, 0.12], [0.42, 0.08, 0.09]], [[0.36, 0.48, 0.14], [0.24, 0.34, 0.1]]],                         // summer: a red-leaved maple, or green
  [[[0.76, 0.2, 0.06], [0.5, 0.1, 0.04]], [[0.78, 0.42, 0.08], [0.52, 0.24, 0.05]], [[0.66, 0.12, 0.1], [0.44, 0.06, 0.06]], [[0.78, 0.56, 0.1], [0.54, 0.34, 0.06]], [[0.5, 0.36, 0.12], [0.32, 0.22, 0.08]]],
];
const CHERRIES = [[[0.8, 0.68, 0.74], [0.7, 0.54, 0.6]], [[0.8, 0.74, 0.77], [0.7, 0.6, 0.66]], [[0.78, 0.6, 0.68], [0.66, 0.46, 0.54]]];
const GINKGO = [[[0.8, 0.7, 0.14], [0.68, 0.56, 0.1]]];
function crownCols(sp, season, u) {
  const list = sp === SP.MAPLE ? MAPLES[season] : sp === SP.CHERRY ? (season === 0 ? CHERRIES : CROWN[SP.BROAD]) : sp === SP.GINKGO ? (season === 2 ? GINKGO : CROWN[SP.BROAD]) : CROWN[sp];
  return list[Math.floor(u * list.length) % list.length];
}
// The season's accents among the broadleaves: in spring the wild cherry, in autumn maples and
// ginkgo, in summer a red-leaved maple here and there.
// They stand in patches a few crowns across (a world noise), so a hillside shows stands of colour
// and not single crowns peeping over the row in front like fruit, and a few on their own.
function accent(W, wx, d, season, u) {
  const p = noise2(wx / 42, d / 34, W.ws + 655);
  if (season === 0) return p > 0.66 || u < 0.05 ? SP.CHERRY : p < 0.2 ? SP.MAPLE : -1;
  if (season === 2) return p > 0.6 || u < 0.07 ? SP.MAPLE : p < 0.2 ? SP.GINKGO : -1;
  return p > 0.72 || u < 0.03 ? SP.MAPLE : -1;
}
// What kind of tree stands on wooded ground here (-1 none). u, u2: the cell's own draws.
function speciesAt(W, S, wx, d, u, u2) {
  const se = seasonAt(W, wx);
  if (S.t !== T.WOOD) return -1;
  let cedarK = 0.5, bam = 0;
  if (S.k === K.VALLEY) { bam = d < S.d0 + 24 && d < 300 ? smooth(0.45, 0.6, noise2(wx / 70, d / 40, W.ws + 651)) : 0; }
  else if (S.k === K.TERRACE && S.hill) cedarK = 0.62;
  if (S.k === K.VALLEY && d < S.d0 + 270 && shrineClear(W, wx, d)) return -1;
  if (bam > 0.5 && u2 < 0.85) return d < 125 ? -1 : SP.BAMBOO;
  const ced = noise2(wx / 190, d / 160, W.ws + 652) > cedarK;
  const a = accent(W, wx, d, se, u);
  if (ced) return a >= 0 && u < 0.12 ? a : SP.CEDAR;
  return a >= 0 ? a : SP.BROAD;
}
const CROWN_MIN = 5.5;
function crownH(sp, u) { return sp === SP.CEDAR ? 20 + 10 * u : sp === SP.BAMBOO ? 11 + 4 * u : sp === SP.PINE ? 9 + 5 * u : 11 + 6 * u; }
// The grove group of a tree of kind sp whose checkerboard parity is par.
const groupOf = (sp, par) => ((sp === SP.CEDAR || sp === SP.PINE) ? 0 : 1) + 2 * (par & 1);
function* crowns(ctx, out, W, dLo, dHi, opts = {}) {
  const kd0 = (opts.kd || 0.0062) / Math.sqrt(Math.max(0.25, Math.min(2, out.density)));
  const maxN = opts.max != null ? opts.max : Infinity;
  const hidden = skyline(ctx, W, Math.max(20, dLo * 0.5), dHi);
  const x0 = ctx.x0, x1 = ctx.x0 + ctx.length;
  let list = [], est = 0;
  const lay = (kd, minS) => {
    list = []; est = 0;
    for (let d0 = dLo, j = 0; d0 < dHi; j++) {
      const s = Math.max(minS, d0 * kd), ds = s * 0.82;
      const row = Math.round(d0 * 10);
      for (let cx = Math.floor((x0 - s) / s); cx * s < x1 + s; cx++) {
        const r = makeRng(hashInts(W.ws, 141, row, cx));
        const wxc = (cx + 0.5 + 0.55 * (r() - 0.5) + (j % 2) * 0.5) * s;
        if (wxc < x0 - s || wxc >= x1 + s) continue;
        const dc = d0 + ds * (0.5 + 0.5 * (r() - 0.5));
        // (how many crowns this cell needs, one above the other, from how fast the ground climbs)
        const ya = W.H(wxc, dc - ds * 0.5);
        // (nothing of a crown can show here, or it is open ground: skip the cell before asking what
        // grows in it)
        if (ya < SEA + 0.5 || hidden(wxc - x0, dc, ya + 40)) continue;
        const yb = W.H(wxc, dc + ds * 0.5);
        if (yb < 2.5 && ya < 2.5 && dc > 60) continue;
        const sl = (yb - ya) / ds, nsub = clamp(Math.ceil(sl / 0.75), 1, 3);
        for (let k = 0; k < nsub; k++) {
          const wx = nsub > 1 ? wxc + (k % 2 ? 0.35 : -0.15) * s : wxc;
          if (wx < x0 || wx >= x1) { r(); r(); r(); continue; }
          const d = nsub > 1 ? dc + ((k + 0.5) / nsub - 0.5) * ds : dc;
          const u1 = r(), u2 = r(), u3 = r();
          const sf = surface(W, wx, d);
          const sp = opts.species ? opts.species(sf, wx, d, u1, u2) : speciesAt(W, sf, wx, d, u1, u2);
          if (sp < 0) continue;
          const H = crownH(sp, u3) * (opts.hk || 1);
          const y = sf.y - 0.3;
          if (CAMY - (y + H) > 0.6 * d || hidden(wx - x0, d, y + H)) continue;
          const w = s * (0.82 + 0.18 * u3);
          const P = 1158 * w / d;
          const n = P < 7 ? 1 : P < 22 ? 3 : P < 55 ? 6 : 10;
          // (the front rank: open ground in front of it)
          const front = P > 14 && surface(W, wx, d - s * 1.1).t !== T.WOOD;
          list.push([wx, d, y, H, w, P, n, sp, u1, u2, front, (cx + j + k) & 1, sf.k]);
          est += n + (front ? 6 : 0);
        }
      }
      d0 += ds;
    }
  };
  const min0 = opts.min || CROWN_MIN;
  lay(kd0, min0);
  for (let t = 0, k = 1; t < 2 && est > maxN * 1.03; t++) { k *= Math.sqrt(est / maxN) * 1.03; lay(kd0 * k, min0 * k); }
  const keep = est > maxN ? maxN / est : 1;
  for (const [wx, d, y, H, w, P, n, sp, u1, u2, front, par] of list) {
    if (keep < 1 && h01(Math.round(wx * 8), Math.round(d * 8), 77) > keep) continue;
    const se = seasonAt(W, wx);
    const cols = crownCols(sp, se, u2);
    const lit = 0.88 + 0.24 * u1;
    yield* crownOf(out, wx - ctx.x0, y, d, H, w, P, n, sp, mul3(cols[0], lit), mul3(cols[1], lit), grove(groupOf(sp, par)), front, u1);
    if (out.due()) yield;
  }
}
// One crown, drawn by its size on the screen P (pixels at 1080p) with n splats.
function* crownOf(out, x, y, d, H, w, P, n, sp, top, low, mv, front, u) {
  const z = -d, sl = -0.1 * w;     // (the lit side: toward the sun, -x)
  const put = (px, py, sx, sy, c, sz = sx * 0.9) => out(px, py, z, sx, sy, sz, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.TREE, mv);
  if (front) {
    // The front rank of a wood, with open ground before it: its feet can be seen, so each crown
    // stands on a trunk. Within about 420 m (the near band and the start of the mid) the trunk is a
    // bole() of its own bark, a mid tone lighter than the shade behind it, standing a little in front
    // of the crown's middle and reaching just into its underside, so the crown does not hang in the
    // air over a dark smudge (what the owner saw: "trees appearing without trunks"). The dark under
    // the canopy stays, but set back behind the trunks and no taller than the gap under the crown.
    // Bamboo shows its culms instead. Further out a crown is a few pixels and keeps the old marks.
    const dk = [0.045, 0.06, 0.04];
    const hc = w * (sp === SP.PINE ? 0.7 : 1.15), hk = Math.min(H * 0.78, w * 3.4);
    const foot = sp === SP.CEDAR ? y + H - hk * (n >= 6 ? 0.98 : 1.1) : sp === SP.BAMBOO ? y + H * 0.32 : y + H - hc * 1.04;
    if (d < 420) {
      const gap = Math.max(1.5, foot - y);
      out(x, y + gap * 0.42, -(d + w * 0.4), w * 0.36, gap * 0.4, w * 0.25, dk[0], dk[1], dk[2], 1, 0, 0, 0, 1, KIND.TREE, mv);
      if (sp === SP.BAMBOO) {
        for (let i = 0; i < 3; i++) { const bx = x + (i - 1) * w * 0.16; strutG(out, bx, y - 0.2, -(d + w * 0.08), bx + (i - 1) * w * 0.06, foot + H * 0.15, -(d + w * 0.08), Math.max(0.09, 0.0006 * d), C.bambooCulm, 3, mv); }
      } else {
        const bark = sp === SP.CEDAR ? BARK.cedar : sp === SP.PINE ? BARK.pine : sp === SP.CHERRY ? BARK.cherry : BARK.grey;
        // (a little behind the crown's middle, so the crown draws over its top and it ends inside
        // the foliage rather than in a point)
        bole(out, x + w * 0.04 * (u - 0.5), y, d + w * 0.08, foot + 0.3 * (sp === SP.CEDAR ? hk * 0.3 : hc), mul3(bark, 0.82 + 0.3 * u), sp === SP.CEDAR ? 1.25 : 1, (u - 0.5) * 0.6, mv);
      }
    } else {
      put(x, y + H * 0.22, w * 0.42, H * 0.2, dk, w * 0.3);
      if (sp === SP.CEDAR || sp === SP.PINE) strutG(out, x + w * 0.05, y, z, x + w * 0.05, y + H * 0.45, z, Math.max(0.0007 * d, w * 0.05), [0.24, 0.15, 0.1], 2, mv);
    }
  }
  if (sp === SP.CEDAR) {
    // a sugi: a tall narrow spire in drooping tiers, dark, a lit edge on the sun's side
    const tip = y + H, hk = Math.min(H * 0.78, w * 3.4);
    if (n === 1) { put(x, tip - hk * 0.42, w * 0.26, hk * 0.36, mix3(low, top, 0.35)); return; }
    if (n === 3) {
      put(x, tip - hk * 0.58, w * 0.3, hk * 0.3, low);
      put(x + sl * 0.5, tip - hk * 0.3, w * 0.17, hk * 0.22, mix3(low, top, 0.6));
      put(x + sl * 1.2, tip - hk * 0.5, w * 0.08, hk * 0.2, top);
      return;
    }
    const nt = n >= 10 ? 5 : 3;
    for (let t = 0; t < nt; t++) {
      const f = t / (nt - 1);
      const ty = tip - hk * (0.88 - 0.72 * f), tw = w * (0.44 - 0.3 * f), th = (hk / nt) * 0.62;
      put(x, ty, tw, th, mix3(low, top, 0.15 * f));
      put(x + sl * (1.4 - f), ty + th * 0.35, tw * 0.5, th * 0.45, mix3(top, low, 0.25 * (1 - f)));
    }
    put(x, tip - hk * 0.05, w * 0.06, hk * 0.08, top);
    return;
  }
  if (sp === SP.BAMBOO) {
    // feathery plumes leaning out from the clump
    const m = n === 1 ? 1 : n === 3 ? 3 : 5;
    for (let i = 0; i < m; i++) {
      // (the plume's long axis is its own x, turned up the lean)
      const a = m === 1 ? 0 : (i / (m - 1) - 0.5) * 0.7, len = H * (0.4 + 0.08 * ((i * 7) % 3));
      const q = quatXTo(Math.sin(a), Math.cos(a), 0);
      const c = i % 2 ? top : mix3(top, low, 0.4);
      out(x + Math.sin(a) * len * 0.5, y + H * 0.55 + Math.cos(a) * len * 0.35, z, len * 0.42, w * 0.17, w * 0.17, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], KIND.TREE, mv);
    }
    return;
  }
  // a broadleaf dome (maple, cherry, ginkgo and pine in their colours): a shaded body under a lit cap
  const pine = sp === SP.PINE;
  const hc = w * (pine ? 0.7 : 1.15), cy = y + H - hc * 0.5, wn = w * 0.88;
  if (n === 1) { put(x, cy, wn * 0.27, hc * 0.3, mix3(low, top, 0.55)); return; }
  put(x, cy - hc * 0.06, wn * 0.27, hc * 0.28, low);
  put(x + sl, cy + hc * 0.2, wn * 0.18, hc * 0.15, top);
  if (n >= 6) {
    put(x - sl * 2, cy - hc * 0.08, wn * 0.17, hc * 0.17, mul3(low, 0.8));
    put(x + sl * 2.3, cy + hc * 0.02, wn * 0.15, hc * 0.15, mix3(top, low, 0.3));
    put(x - sl * 1.1, cy + hc * 0.26, wn * 0.13, hc * 0.1, mul3(top, 1.08));
  }
  if (n >= 10) {
    // lumps round the edge, so a near crown has an outline and not a ball's
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * 6.283 + u * 6.283, rx = Math.cos(a) * wn * 0.28, ry = Math.sin(a) * hc * 0.24;
      put(x + rx, cy + ry, wn * 0.12, hc * 0.12, ry > 0 ? top : low);
    }
    if (!pine && H > hc + 1) put(x, y + (H - hc) * 0.5, Math.max(0.0007 * d, w * 0.04), (H - hc) * 0.5, [0.18, 0.14, 0.11]);
  }
}
// A thin straight member with a motion class (kit strut() has none), as a grove tree's trunk.
function strutG(out, ax, ay, az, bx, by, bz, r, c, n, mv) { strutM(out, ax, ay, az, bx, by, bz, r, c, n, KIND.TREE, mv); }

// Bark: mid tones, lighter than the shade under a wood and darker than a field or the sky, so a trunk
// separates from whatever stands behind it.
const BARK = {
  grey: [0.36, 0.33, 0.29],      // maples, zelkova and the other broadleaves: smooth grey bark
  cherry: [0.34, 0.23, 0.2],     // dark red-brown, banded
  cedar: [0.42, 0.25, 0.15],     // sugi: red-brown, fibrous
  pine: [0.36, 0.27, 0.21],      // black pine: grey-brown plates
};
// A trunk that reads at speed: from the ground at y0 up to `top` (just inside the crown's underside),
// leaning `lean` metres along x at the top. The motion blur smears a splat sideways by about 640 / d
// px on a 1080p screen, and a trunk r thick shows about 4 r * 1158 / d px wide, so their ratio does
// not change with distance: r = 0.2 m keeps a trunk about as wide as its own smear at any range, and
// the floor of 0.0011 d keeps it 5 px wide at 300 m. Three pieces tapering up the bole, and a lit
// sliver on the sun's side (-x, toward the camera) so it reads as round and not as a dark crack. k
// scales the thickness (a cedar's is stouter). mv: a motion class for a plain out (the grove
// group); an out from groveOut() sets its own.
function bole(out, x, y0, d, top, bark, k = 1, lean = 0, mv = 0) {
  const r = Math.max(0.2, 0.0011 * d) * k, y1 = Math.max(y0 + 1, top), len = y1 - y0 + 0.3;
  const q = quatDir(lean, len, 0), sl = (len / 3) * 0.5;
  for (let i = 0; i < 3; i++) {
    const t = (i + 0.5) / 3, rr = r * (1.12 - 0.3 * t);
    out(x + lean * t, y0 - 0.3 + len * t, -d, sl, rr, rr, bark[0], bark[1], bark[2], 1, q[0], q[1], q[2], q[3], KIND.TREE, mv);
  }
  const lit = mul3(bark, 1.25);
  const ls = (len * 0.8 / 2) * 0.5;
  for (let i = 0; i < 2; i++) {
    const t = 0.1 + (i + 0.5) / 2 * 0.75;
    out(x + lean * t - r * 0.4, y0 - 0.3 + len * t, -(d - r * 0.6), ls, r * 0.42, r * 0.42, lit[0], lit[1], lit[2], 1, q[0], q[1], q[2], q[3], KIND.TREE, mv);
  }
}

// An out that tags every splat that is not a light with one grove group (lights keep their own
// class): for trees drawn by the old helpers (cherry(), pine(), conifer(), bamboo()) and buildings.
function groveOut(out, g) { return tagOut(out, grove(g)); }
// An out that tags every splat that is not a light with the motion class mv.
function tagOut(out, mv) {
  const cache = out.tagOuts || (out.tagOuts = {});
  const g = mv;
  if (cache[g]) return cache[g];
  const b = (x, y, z, sx, sy, sz, r, gg, bb, o = 1, qx = 0, qy = 0, qz = 0, qw = 1, k = KIND.OTHER, m = 0) => out(x, y, z, sx, sy, sz, r, gg, bb, o, qx, qy, qz, qw, k, k === KIND.LIGHT ? m : mv);
  b.due = out.due; b.density = out.density; b.detailK = out.detailK; b.ctx = out.ctx; b.left = out.left;
  b.q = (x, y, z, sx, sy, sz, c, o, q, kind) => b(x, y, z, sx, sy, sz, c[0], c[1], c[2], o, q ? q[0] : 0, q ? q[1] : 0, q ? q[2] : 0, q ? q[3] : 1, kind);
  cache[g] = b;
  return b;
}
// A placed tree's grove group, from its kind and a hash of its place.
const placedGroup = (cedar, wx, d) => (cedar ? 0 : 1) + 2 * (hashInts(Math.round(wx), Math.round(d), 91) & 1);

// A clump of bamboo (as karst.js draws it): arching culms with feathery sprays hanging from them.
//   opts: { rng, height, width, y, kind, color, n, culms }
function* bamboo(ctx, out, x, d, opts = {}) {
  const rng = opts.rng || ctx.rng;
  const H = opts.height || 9, Wd = opts.width || H * 0.5;
  const y0 = opts.y != null ? opts.y : W0H(ctx, x, d) - 0.1;
  const kind = opts.kind != null ? opts.kind : KIND.TREE;
  const n = Math.max(6, Math.round(opts.n || treeSplats(out, d, Wd + H * 0.4) * 1.2));
  const culms = opts.culms || clamp(Math.round(10 + H * 1.4 * rng()), 6, 28);
  const leaf = opts.color || C.bambooLeaf;
  const fine = Math.max(0.06, detail(out, d, 0.9));
  const nCore = Math.round(n * 0.06);
  yield* blob(ctx, out, x, y0 + H * 0.45, d, Wd * 0.18, H * 0.28, Wd * 0.15, { n: nCore, color: mul3(leaf, 0.55), rng, kind, inner: 0.6, amb: 0.5, clump: 0.8 });
  const per = Math.max(2, Math.floor((n - nCore) / culms));
  for (let cI = 0; cI < culms; cI++) {
    const ang = rng() * Math.PI * 2, br = Wd * 0.16 * Math.sqrt(rng());
    const bx = x + Math.cos(ang) * br, bd = d + Math.sin(ang) * br * 0.7;
    let ox = Math.cos(ang) * 1.3, oz = Math.sin(ang) * 0.6;
    const ol = Math.hypot(ox, oz) || 1; ox /= ol; oz /= ol;
    const lean = 0.03 + 0.08 * rng(), arch = 0.12 + 0.25 * rng();
    const h = H * (0.65 + 0.35 * rng());
    const P = (s) => [bx + ox * h * (lean * s + arch * 0.45 * Math.pow(s, 2.4)), y0 + h * (s - 0.16 * arch * s * s * s), bd + oz * h * (lean * s + arch * 0.45 * Math.pow(s, 2.4))];
    const nStem = Math.max(1, Math.round(per * 0.1));
    const cr = Math.max(0.03, fine * 0.3);
    for (let k = 0; k < nStem; k++) {
      const s = (k + 0.5) / nStem * 0.8;
      const [px, py, pd] = P(s), [qx, qy, qd] = P(s + 0.02);
      const qq = quatDir(qx - px, qy - py, -(qd - pd));   // (quatXTo wants a unit vector)
      const len = (h * 0.8 / nStem) * 0.6;
      const c = mix3(C.bambooCulm, C.bambooLeaf, 0.5 * s);
      out(px, py, -pd, Math.max(len, cr), cr, cr, c[0], c[1], c[2], 1, qq[0], qq[1], qq[2], qq[3], kind);
    }
    const nLeaf = per - nStem;
    for (let k = 0; k < nLeaf; k++) {
      const s = 0.45 + 0.55 * Math.pow(rng(), 0.5);
      const [px, py, pd] = P(s);
      const sp = h * (0.1 + 0.16 * s);
      const dx = ox * rng() * sp + (rng() - 0.5) * sp, dy = -(0.2 + rng()) * sp, dz = (rng() - 0.5) * 1.2 * sp;
      const lx = px + dx, ly = py + dy, lz = pd + dz;
      const nx = (lx - bx) / (h * 0.4), nz = -(lz - bd) / (h * 0.4) + 0.4, ny = 0.6;
      let c = mix3(leaf, C.bambooLit, smooth(0.5, 1, s) * 0.6 * rng());
      c = jitter(shade(c, nx, ny, nz, 0.62, 0.45), rng, 0.12);
      const lw = Math.max(fine * 0.8, 0.09), ll = Math.max(lw * lerp(2.6, 1.3, smooth(15, 50, d)), 0.3);
      const qq = quatDir(ox * 0.6 + (rng() - 0.5), -0.6 - rng() * 0.5, -oz * 0.6 + (rng() - 0.5));
      out(lx, ly, -lz, ll, lw, lw, c[0], c[1], c[2], 0.92, qq[0], qq[1], qq[2], qq[3], kind);
      if (out.due()) yield;
    }
  }
}
const W0H = (ctx, x, d) => ctx.terrain.height(ctx.x0 + x, d);

// A mass of foliage drawn in strokes: a dark heart, and over it n small elongated splats lying
// round its surface, lit above and on the sun's side (top), in shade beneath (low). Kit blob()'s
// round splats, sized to cover, made soft cushions of the placed trees at 40 to 200 m; a stroke
// half as wide as it is long has an edge, and its direction is the tree's habit: style 0 leaves
// every way (maple, cherry), 1 needles standing up off a pad (pine), 2 sprays drooping (sugi).
function* sprays(out, x, y, d, rx, ry, rz, n, top, low, rng, style = 0) {
  const hc = mul3(low, 0.6);
  out(x, y - ry * 0.12, -d, rx * 0.5, ry * 0.5, rz * 0.5, hc[0], hc[1], hc[2], 1, 0, 0, 0, 1, KIND.TREE);
  const m = Math.max(3, Math.round(n) - 1), area = 2 * Math.PI * (rx * ry + ry * rz + rx * rz) / 3 * 1.2;
  const sl = clamp(Math.sqrt(area / m) * 0.85, Math.max(0.06, 0.0007 * d), Math.max(0.06, Math.min(rx, ry, rz) * 0.9)), sw = sl * (style === 1 ? 0.34 : 0.46);
  for (let i = 0; i < m; i++) {
    let ux = rng() * 2 - 1, uy = rng() * 2 - 1, uz = rng() * 2 - 1;
    const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
    if (uz < -0.2 && rng() < 0.75) uz = -uz;
    if (uy < -0.35 && rng() < 0.5) uy = -uy;
    const rad = 0.74 + 0.3 * rng(), lt = clamp(0.42 + 0.6 * uy - 0.16 * ux + 0.1 * uz, 0, 1);
    const c = mul3(mix3(low, top, lt), 0.88 + 0.26 * rng());
    const q = style === 1 ? quatDir(ux * 0.8 + (rng() - 0.5) * 0.7, 0.55 + 0.4 * rng(), uz * 0.3)
      : style === 2 ? quatDir(ux + (rng() - 0.5) * 0.3, -0.5 - 0.4 * rng(), uz * 0.3)
        : quatDir(ux * 0.6 + (rng() - 0.5), -0.25 + (rng() - 0.5) * 0.8, (rng() - 0.5) * 0.6);
    out(x + ux * rx * rad, y + uy * ry * rad, -d + uz * rz * rad, sl * (0.75 + 0.5 * rng()), sw, sw, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], KIND.TREE);
    if (out.due()) yield;
  }
}
// A near sugi cedar, drawn whole: a straight red-brown trunk and a tall narrow crown of drooping
// tiers, each tier a dark mass under sprays that hang outward, lit along their upper side.
function* sugi(ctx, out, x, d, y0, rng, H = 24) {
  const w = H * (0.2 + 0.05 * rng());
  bole(out, x, y0, d, y0 + H * 0.5, BARK.cedar, 1.3);
  const nt = clamp(Math.round(treeSplats(out, d, w) / 14), 4, 9);
  const per = Math.max(3, Math.round(treeSplats(out, d, w) * 1.2 / nt));
  for (let t = 0; t < nt; t++) {
    const f = t / (nt - 1), ty = y0 + H * (0.38 + 0.58 * f), tw = w * (1 - 0.75 * f) * 0.55;
    yield* sprays(out, x, ty, d, tw, H * 0.06 + tw * 0.25, tw * 0.9, per, mix3([0.15, 0.25, 0.15], [0.2, 0.3, 0.16], f), [0.04, 0.08, 0.06], rng, 2);
  }
  out(x, y0 + H, -d, w * 0.06, H * 0.05, w * 0.06, 0.12, 0.2, 0.13, 1, 0, 0, 0, 1, KIND.TREE);
}
// A near maple: tiers of leaves spread flat, one above another, in the season's colour, on boughs
// from a low fork in a short grey trunk that shows for a third of the tree's height.
function* maple(ctx, out, x, d, y0, rng, season) {
  const H = 6 + 3 * rng(), Wc = H * (1.3 + 0.3 * rng());
  const cols = crownCols(SP.MAPLE, season === 1 ? 2 : season, rng());
  const tr = Math.max(0.2, 0.0011 * d), fork = y0 + H * 0.44;
  bole(out, x, y0, d, fork + 0.5, BARK.grey, 1, 0.4);
  const n = Math.max(8, Math.round(treeSplats(out, d, Wc)));
  const L = n < 40 ? [[0, 0.76, 0.46, 1]] : [[-0.31, 0.6, 0.27, 0.2], [0.3, 0.64, 0.28, 0.2], [0, 0.7, 0.28, 0.18], [-0.13, 0.8, 0.29, 0.22], [0.15, 0.87, 0.26, 0.2]];
  const top = mul3(cols[0], 1.04), low = mul3(cols[1], 0.72);
  for (const [fx, fy, fr, share] of L) {
    const lx = x + 0.4 + fx * Wc + (rng() - 0.5) * 0.6, ly = y0 + H * fy, lr = Wc * fr;
    if (fx) strut(out, x + 0.4, fork, -d, lx, ly - lr * 0.15, -d, tr * 0.45, BARK.grey, 2, 1, KIND.TREE);
    yield* sprays(out, lx, ly, d + (rng() - 0.5) * 2, lr, lr * 0.38, lr * 0.8, n * share, top, low, rng, 0);
  }
}
// ---------------------------------------------------------------------------------------------
// Fuji: the one mountain
// ---------------------------------------------------------------------------------------------
// --- Fuji: there is one. It does not stand at a place along the line and scroll past like the rest
// of the country: it is a backdrop that stays with the journey (see the engine's backdrop and the
// biome's export below), drifting slowly across the window and turning a little as the line bends
// round it. Each world (each new stretch of scenery) has its own variant of the one mountain.
const FCELL = 9000;      // spacing of the things that used to stand before a Fuji (the dreamlike torii)
const AM = 2.3;          // the lattice goes this far round the cone each way from the side facing the line
const FUJI_D = 11000;    // its axis stands this far from the line
function theFuji(W) {
  return cget(W.fujis, 'one', () => {
    const r = makeRng(hashInts(W.ws, 3001, 0));
    const H = 3300 + 300 * r();
    return makeCone({
      i: 0, wx: 0, d: FUJI_D, H, R: H * (2.35 + 0.2 * r()),
      p: 1.6 + 0.15 * r(), u0: 0.03 + 0.008 * r(), s: hashInts(W.ws, 3002, 0),
      snow: 0.52 + 0.18 * r(), osawa: (r() - 0.5) * 1.4,
      belt: r() < 0.4, cap: r() < 0.22, bank: r() < 0.16,
    });
  });
}
// Nothing in the scrolling world is a Fuji any more: the lookups below find none.
function fujiSite() { return null; }
function makeCone(c) {
  c.ng = 8.5 + 3 * h01(c.s, 1, 1);           // gullies per radian round the cone
  c.hoei = (h01(c.s, 2, 1) - 0.5) * 2;       // where the side crater sits
  return c;
}
function fujiNear(W, wx) {
  const i0 = Math.floor(wx / FCELL);
  let best = null, bd = Infinity;
  for (let i = i0 - 1; i <= i0 + 1; i++) {
    const f = fujiSite(W, i);
    if (f && Math.abs(f.wx - wx) < bd) { bd = Math.abs(f.wx - wx); best = f; }
  }
  return best;
}
// 1 where the country lies open towards the mountain, 0 where low hills rise and hide it for a
// while: slow stretches along the line.
function fujiFront(W, wx) { return smooth(0.36, 0.56, noise1(wx / 7000, W.ws + 3003)); }

// The cone's height at (rho, theta) round its axis. theta = 0 faces the line.
function gullyOf(c, rho, th) {
  const w = 1.4 * noise1(rho / 1700, c.s + 3);
  const a = smooth(0.46, 0.2, noise1(th * c.ng + w, c.s + 2));
  const b = smooth(0.42, 0.2, noise1(th * c.ng * 2.7 + 2 * w + rho / 2600, c.s + 4));
  return Math.max(a, 0.65 * b);
}
let LASTG = 0;          // the gully value coneHeight found last (fujiColor reuses it)
function coneHeight(c, rho, th) {
  const u = rho / c.R;
  if (u >= 1) return 0;
  let h = c.H * Math.pow(1 - (u < c.u0 ? c.u0 : u), c.p);
  if (u < c.u0 * 1.8) h += c.H * 0.008 * (noise1(th * 3.4, c.s + 5) - 0.45) * smooth(c.u0 * 1.8, c.u0 * 0.7, u);   // the crater rim
  const gb = smooth(0.02, 0.09, u) * smooth(0.75, 0.3, u);
  LASTG = gb > 0 || u < 0.85 ? gullyOf(c, rho, th) : 0;
  if (gb > 0) h -= c.H * 0.017 * LASTG * gb;
  // the great ravine down one flank, and the side crater's shoulder on another
  const da = Math.abs(th - c.osawa);
  if (da < 0.1) h -= c.H * 0.035 * smooth(0.1, 0, da) * smooth(0.02, 0.07, u) * smooth(0.5, 0.2, u);
  const dh = Math.abs(th - c.hoei);
  if (dh < 0.35) h += c.H * 0.03 * smooth(0.35, 0, dh) * Math.exp(-sq((u - 0.32) / 0.08));
  return h;
}

// ---------------------------------------------------------------------------------------------
// Fuji: the cone lattice
// ---------------------------------------------------------------------------------------------
// Rows of the lattice for spacing delta (radians of view): marched down the profile from the summit,
// each step as long as it takes the slope to climb delta in the window (capped on the flat foot).
function coneRows(c, delta) {
  const rho = [], drho = [];
  let r = c.R * c.u0 * 0.5;
  for (let k = 0; k < 4000; k++) {
    const u = r / c.R;
    if (u >= 1) break;
    const hRow = c.H * Math.pow(1 - Math.max(u, c.u0), c.p);
    if (hRow < 18) break;
    const D = c.d - 0.5 * r;
    const hp = u < c.u0 ? 0 : (c.H * c.p * Math.pow(1 - u, c.p - 1)) / c.R;
    const step = Math.min(delta * D / Math.max(hp, 1e-4), 420, Math.max(delta * D * 1.2, Math.min(c.R * c.u0 * 0.9, delta * D * 2.5)));
    rho.push(r); drho.push(step);
    r += step;
  }
  return { rho, drho };
}
// Column step round the cone at row rho, angle th: delta of view at the point's distance.
const colStep = (c, rho, th, delta) => Math.min(0.45, (delta * (c.d - rho * Math.cos(th))) / rho);

// How many lattice points of a group of cones fall in the worst 8 km window, at spacing D0 (cached).
const D0 = 0.006;
function groupLoad(W, key, cones) {
  return cget(W.groups, key, () => {
    let lo = Infinity, hi = -Infinity;
    for (const c of cones) { lo = Math.min(lo, c.wx - c.R); hi = Math.max(hi, c.wx + c.R); }
    const BIN = 250, nb = Math.ceil((hi - lo) / BIN) + 1, bins = new Float64Array(nb);
    for (const c of cones) {
      const { rho, drho } = coneRows(c, D0);
      for (let k = 0; k < rho.length; k++) {
        const rr = rho[k];
        for (const sg of [1, -1]) {
          let th = sg > 0 ? colStep(c, rr, 0, D0) * 0.5 : -colStep(c, rr, 0, D0) * 0.5;
          while (Math.abs(th) < AM) {
            const wx = c.wx + rr * Math.sin(th), d = c.d - rr * Math.cos(th);
            if (d < 14600) bins[Math.floor((wx - lo) / BIN)]++;
            th += sg * colStep(c, rr, th, D0);
          }
        }
      }
    }
    const win = Math.round(8000 / BIN);
    let best = 0, sum = 0;
    for (let b = 0; b < nb; b++) { sum += bins[b]; if (b >= win) sum -= bins[b - win]; best = Math.max(best, sum); }
    return best * D0 * D0;      // lattice points ~ load / delta^2
  });
}
// Is this world point covered by a cone's lattice (so the plain fill should leave it)?
// (the smooth profile is enough here, and much cheaper than the full height)
function inCone(fl, wx, d) {
  if (d < 1500) return false;
  for (const f of fl) {
    const dx = wx - f.wx, dd = f.d - d;
    if (Math.abs(dx) > f.R || Math.abs(dd) > f.R) continue;
    const rho = Math.hypot(dx, dd);
    if (rho >= f.R * 0.97) continue;
    if (f.H * Math.pow(1 - Math.max(rho / f.R, f.u0), f.p) >= 22 && Math.abs(Math.atan2(dx, dd)) < AM) return true;
  }
  return false;
}

// Snow, cinder, forest and the foot, lit from the surface normal against the sun. Pure function.
const FCOL = [0, 0, 0];
function fujiColor(c, h, rho, th, nx, ny, nz, jh, g) {
  const hf = h / c.H;
  const sl = c.snow + 0.05 * (noise1(th * 2.1, c.s + 7) - 0.5) + 0.03 * (noise1(th * 16 + rho / 900, c.s + 12) - 0.5);
  // snow lies longest in the gullies: white fingers running down between dark ridges
  const finger = g * (0.05 + 0.2 * noise1(rho / 500 + th * 5, c.s + 8));
  const bare = (1 - g) * 0.05 * noise1(th * 30 + rho / 220, c.s + 9);
  const sn = smooth(sl - 0.01, sl + 0.01, hf + finger - bare);
  const lit = Math.max(0, nx * SUN[0] + ny * SUN[1] + nz * SUN[2]);
  // cinder (ridges a little paler), forest below the tree line, green at the foot
  const tr = (1 - g) * 0.6 + 0.4 * noise1(rho / 250 + th * 9, c.s + 10);
  const tl = 0.58 + 0.05 * (noise1(th * 3.3, c.s + 11) - 0.5);
  const tf = smooth(tl - 0.05, tl + 0.04, hf + 0.03 * g), tlw = smooth(0.01, 0.07, hf);
  const k = 0.36 + 0.9 * lit;
  const aer = 0.2 * (1 - 0.5 * sn) + 0.15 * smooth(0.25, 0.02, hf);
  const ts = smooth(0.12, 0.7, lit);
  const j = (1 + 0.05 * (((jh >>> 20) & 255) / 255 - 0.5));
  for (let i = 0; i < 3; i++) {
    let v = C.fujiRock[i] + (C.fujiRidge[i] - C.fujiRock[i]) * tr;
    v = C.fujiForest[i] + (v - C.fujiForest[i]) * tf;
    v = C.fujiLow[i] + (v - C.fujiLow[i]) * tlw;
    v *= k;
    if (sn > 0) v += (C.snowShade[i] + (C.snow[i] - C.snowShade[i]) * ts - v) * sn;
    v += (C.aerial[i] - v) * aer;
    FCOL[i] = v * j;
  }
  return FCOL;
}

// Draw the cones of a group (a Fuji, and at level 1 its companions), each lattice point in the chunk
// whose x range holds it. y follows the shared terrain, so the foot meets the plain fill.
function* drawCones(ctx, out, W, cones, delta, kind0) {
  const x0 = ctx.x0, L = ctx.length, fl = fujisFor(W, ctx);
  const dMax = ctx.zFar + 590, dMin = ctx.zNear - 40;
  for (let ci = 0; ci < cones.length; ci++) {
    const c = cones[ci], kind = c.surreal ? KIND.SURREAL : kind0;
    if (c.wx + c.R < x0 || c.wx - c.R > x0 + L) continue;
    const { rho, drho } = coneRows(c, delta);
    for (let k = 0; k < rho.length; k++) {
      const rr0 = rho[k], dr = drho[k];
      for (let sg = 1; sg >= -1; sg -= 2) {
        let j = 0;
        let th = sg * colStep(c, rr0, 0, delta) * 0.5;
        while (Math.abs(th) < AM) {
          const dth = colStep(c, rr0, th, delta);
          const thNow = th;
          th += sg * dth;
          j++;
          const xa = c.wx + rr0 * Math.sin(thNow) - x0;
          if (xa < -dr - 60 || xa > L + dr + 60) continue;
          const jh = hashInts(c.s, k, sg * j);
          const rr = rr0 + (((jh & 1023) / 1023) - 0.5) * 0.4 * dr;
          const tt = thNow + ((((jh >>> 10) & 1023) / 1023) - 0.5) * 0.4 * dth;
          const st = Math.sin(tt), ct = Math.cos(tt);
          const wx = c.wx + rr * st, d = c.d - rr * ct;
          const x = wx - x0;
          if (!(x >= 0 && x < L) || d > dMax || d < dMin) continue;
          const h = coneHeight(c, rr, tt), g = LASTG;
          if (h < 16) continue;
          // hidden inside a companion cone?
          let hidden = false;
          for (let o = 0; o < cones.length; o++) {
            if (o === ci) continue;
            const c2 = cones[o], rho2 = Math.hypot(wx - c2.wx, c2.d - d);
            if (rho2 < c2.R && coneHeight(c2, rho2, Math.atan2(wx - c2.wx, c2.d - d)) > h + 15) { hidden = true; break; }
          }
          if (hidden) continue;
          const er = Math.max(4, 0.25 * dr), et = Math.max(0.0005, 0.25 * dth);
          const hr = (coneHeight(c, rr + er, tt) - h) / er, ht = (coneHeight(c, rr, tt + et) - h) / et;
          let nx = -hr * st - (ht * ct) / rr, ny = 1, nz = -hr * ct + (ht * st) / rr;
          const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
          const y = (ctx.flatBase != null ? ctx.flatBase : baseAt(W, wx, d, fl)) + h;
          const col = fujiColor(c, h, rr, tt, nx, ny, nz, jh, g);
          const q = quatUV(ct, 0, -st, nx, ny, nz);       // local x round the cone, y the normal
          const sx = Math.max(0.72 * rr * dth, 1), sz = 0.72 * dr * Math.sqrt(1 + hr * hr);
          // (local z is x cross normal: up and down the slope)
          out(x, y, -d, sx, Math.min(sx, sz) * 0.12, sz, col[0], col[1], col[2], 1, q[0], q[1], q[2], q[3], kind);
          if (out.due()) yield;
        }
      }
    }
  }
}
// quatUV puts local y on the second vector; the disc's thin axis must be the normal, so swap: a
// disc with radii (sx, thin, sz) whose local y is the normal.
// (quatUV(u, n) gives local x = u, local y = n, local z = u x n: exactly that.)

// The cones a Fuji brings: itself, and at level 1 (logic) a smaller twin beside it.
function fujiGroup(W, f, logic) {
  if (!(logic > 0)) return [f];
  return cget(W.misc, 'twin' + f.i, () => {
    const side = h01(f.s, 5, 1) < 0.5 ? -1 : 1;
    const k = 0.5 + 0.08 * h01(f.s, 6, 1);
    const t = makeCone({ ...f, i: f.i + 0.5, wx: f.wx + side * f.R * (0.95 + 0.25 * k), d: f.d + 900, H: f.H * k, R: f.R * k, s: hashInts(f.s, 99), snow: f.snow - 0.06, surreal: true });
    return [f, t];
  });
}
// Small Fujis ringing the horizon at level 1 (logic), clear of the real ones.
const RCELL = 6000;
function ringCone(W, i) {
  return cget(W.misc, 'ring' + i, () => {
    const r = makeRng(hashInts(W.ws, 3101, i));
    const wx = (i + 0.25 + 0.5 * r()) * RCELL;
    const f = fujiNear(W, wx);
    if (r() < 0.35 || (f && Math.abs(f.wx - wx) < f.R + 2600)) return null;
    const H = 700 + 450 * r();
    return makeCone({ i: 1000 + i, wx, d: 12300 + 500 * r(), H, R: H * 2.4, p: 1.6, u0: 0.04, s: hashInts(W.ws, 3102, i), snow: 0.55 + 0.1 * r(), osawa: 9, belt: false, cap: false, bank: false });
  });
}

// Cloud round a Fuji: a belt at its waist, a cap over its summit, or a bank hiding its upper slopes.
// Rounded puffs (no wider than a few times their height) that billow (MOVE.VAPOUR).
function* fujiClouds(ctx, out, W, f, k = 1) {
  if (!f.belt && !f.cap && !f.bank) return;
  const r = makeRng(hashInts(f.s, 77));
  const rhoAt = (hf) => f.R * (1 - Math.pow(hf, 1 / f.p));
  const puff = (wx, y, d, s, op) => {
    const sh = 0.75 + 0.25 * r();
    const c = mix3(C.cloudShade, C.cloud, sh);
    out(wx - ctx.x0, y, -d, s, s * (0.32 + 0.12 * r()), s * 0.7, c[0], c[1], c[2], op, 0, 0, 0, 1, KIND.OTHER, MOVE.VAPOUR);
  };
  if (f.belt) {
    const hf = (0.3 + 0.2 * r()) * k, n = 90;
    for (let i = 0; i < n; i++) {
      const th = (i / (n - 1) * 2 - 1) * 1.75 + (r() - 0.5) * 0.05;
      const rr = rhoAt(hf + (r() - 0.5) * 0.04) + 120 + 380 * r();
      const y = f.H * hf * (1 + (r() - 0.5) * 0.12);
      const s = (230 + 260 * r()) * (0.7 + 0.5 * Math.cos(th * 0.6));
      if (r() < 0.82) puff(f.wx + rr * Math.sin(th), y, f.d - rr * Math.cos(th), s, 0.55 + 0.35 * r());
      if (out.due()) yield;
    }
  }
  if (f.cap) {
    // a lens of cloud sitting over the summit
    const cy = f.H * 1.07, cx = f.wx + (r() - 0.5) * 600, Rl = f.R * (0.13 + 0.05 * r());
    for (let i = 0; i < 46; i++) {
      const a = r() * 2 - 1, b = (r() - 0.5) * 1.2;
      const t = 1 - a * a;
      puff(cx + a * Rl, cy + (r() - 0.4) * 140 * t + 40 * (1 - t), f.d + b * Rl * 0.6 * Math.sqrt(t) - 80, 180 + 160 * t * r() + 80, 0.6 + 0.3 * r());
    }
  }
  if (f.bank) {
    for (let i = 0; i < 170; i++) {
      const th = (r() * 2 - 1) * 1.6;
      const hf = 0.22 + 0.5 * Math.pow(r(), 0.8);
      const rr = rhoAt(Math.min(0.95, hf)) + 150 + 500 * r();
      puff(f.wx + rr * Math.sin(th), f.H * hf, f.d - rr * Math.cos(th), 420 + 420 * r(), 0.6 + 0.3 * r());
      if (out.due()) yield;
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------------------------
// A local frame at (x, base, d) turned by yaw: lz points out of the front (toward the line at yaw 0).
function frame(x, base, d, yaw) {
  const ex = Math.cos(yaw), ez = -Math.sin(yaw), fx = Math.sin(yaw), fz = Math.cos(yaw);
  return {
    ex, ez, fx, fz,
    P: (lx, ly, lz) => [x + ex * lx + fx * lz, base + ly, -d + ez * lx + fz * lz],
    V: (lx, ly, lz) => { const v = [ex * lx + fx * lz, ly, ez * lx + fz * lz]; const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; },
  };
}
// Fill a parallelogram with discs on a jittered grid: o corner, u and v unit edge directions, lu and lv
// their lengths. colorAt(a, b) -> [r,g,b], null (skip) or { c, light } (a lit window).
function* quad(out, o, u, v, lu, lv, s, colorAt, kind, rng, move = 0) {
  const q = quatUV(u[0], u[1], u[2], v[0], v[1], v[2]);
  const nu = Math.max(1, Math.round(lu / (s * 1.45))), nv = Math.max(1, Math.round(lv / (s * 1.45)));
  const su = (lu / nu) * 0.66, sv = (lv / nv) * 0.66, th = Math.min(su, sv) * 0.12;
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = (i + 0.5 + (rng() - 0.5) * 0.25) / nu, b = (j + 0.5 + (rng() - 0.5) * 0.25) / nv;
      let c = colorAt(a, b);
      if (!c) continue;
      let k = kind;
      if (c.light) { k = KIND.LIGHT; c = c.c; }
      out(o[0] + u[0] * a * lu + v[0] * b * lv, o[1] + u[1] * a * lu + v[1] * b * lv, o[2] + u[2] * a * lu + v[2] * b * lv, su, sv, th, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], k, move);
    }
    if (out.due()) yield;
  }
}
// A trapezoid (a roof slope, a hip end): width lu0 at the o edge, lu1 (centred) at the far edge.
function* trap(out, o, u, v, lu0, lu1, lv, s, col, kind, rng) {
  const q = quatUV(u[0], u[1], u[2], v[0], v[1], v[2]);
  const nv = Math.max(1, Math.round(lv / (s * 1.45))), sv = (lv / nv) * 0.66;
  for (let j = 0; j < nv; j++) {
    const b = (j + 0.5) / nv, wb = lu0 + (lu1 - lu0) * b, off = (lu0 - wb) / 2;
    const nu = Math.max(1, Math.round(wb / (s * 1.45))), su = (wb / nu) * 0.66;
    for (let i = 0; i < nu; i++) {
      const a = off + ((i + 0.5 + (rng() - 0.5) * 0.2) / nu) * wb;
      const c = jitter(j === 0 ? mul3(col, 0.72) : col, rng, 0.05);
      out(o[0] + u[0] * a + v[0] * b * lv, o[1] + u[1] * a + v[1] * b * lv, o[2] + u[2] * a + v[2] * b * lv, su, sv, Math.min(su, sv) * 0.12, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], kind);
    }
    if (out.due()) yield;
  }
}
// Shade a roof colour by the slope's normal (u x v, turned to face up).
function roofTone(c, u, v, k = 1) {
  let nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0];
  if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
  return mul3(shade(c, nx, ny, nz, 0.55, 0.55), k);
}
// A hipped (yosemune) or gabled (kirizuma) roof over a w x dep box whose walls are hh tall.
function* roof(out, F, w, dep, hh, rh, hip, col, s, kind, rng) {
  const ov = 0.6, W2 = w + 2 * ov, D2 = dep + 2 * ov;
  const Lr = hip ? Math.max(0.6, W2 - D2) : W2;
  const lv = Math.hypot(rh, D2 / 2);
  const uF = F.V(1, 0, 0), vF = F.V(0, rh, -D2 / 2), uB = F.V(-1, 0, 0), vB = F.V(0, rh, D2 / 2);
  yield* trap(out, F.P(-W2 / 2, hh, D2 / 2), uF, vF, W2, Lr, lv, s, roofTone(col, uF, vF), kind, rng);
  yield* trap(out, F.P(W2 / 2, hh, -D2 / 2), uB, vB, W2, Lr, lv, s, roofTone(col, uB, vB, 0.9), kind, rng);
  const rs = Math.max(0.12, s * 0.55), dark = C.tileDark;
  if (hip) {
    const run = (W2 - Lr) / 2, le = Math.hypot(run, rh);
    for (const sg of [-1, 1]) {
      const u = F.V(0, 0, sg), v = F.V(sg * run, rh, 0);
      yield* trap(out, F.P(-sg * W2 / 2, hh, -sg * D2 / 2), u, F.V(-sg * -run, rh, 0), D2, 0, le, s, roofTone(col, u, F.V(sg * run, rh, 0), sg > 0 ? 1.05 : 0.85), kind, rng);
      void v;
      // the hip ridges, dark lines from the eave corners to the ridge ends
      for (const sz of [-1, 1]) {
        const a = F.P(-sg * W2 / 2, hh + 0.08, sz * D2 / 2), b = F.P(-sg * Lr / 2, hh + rh + 0.1, 0);
        strut(out, a[0], a[1], a[2], b[0], b[1], b[2], rs * 0.8, dark, Math.max(2, Math.round(le / (rs * 4))), 1, kind);
      }
    }
  } else {
    // gable verges
    for (const sg of [-1, 1]) for (const sz of [-1, 1]) {
      const a = F.P(sg * W2 / 2, hh, sz * D2 / 2), b = F.P(sg * W2 / 2, hh + rh + 0.05, 0);
      strut(out, a[0], a[1], a[2], b[0], b[1], b[2], rs * 0.8, dark, Math.max(2, Math.round(lv / (rs * 4))), 1, kind);
    }
  }
  // the ridge, its ends raised (onigawara)
  const a = F.P(-Lr / 2 - 0.2, hh + rh + 0.12, 0), b = F.P(Lr / 2 + 0.2, hh + rh + 0.12, 0);
  strut(out, a[0], a[1], a[2], b[0], b[1], b[2], rs * 1.2, dark, Math.max(2, Math.round(Lr / (rs * 4))), 1, kind);
  for (const sg of [-1, 1]) { const e = F.P(sg * (Lr / 2 + 0.1), hh + rh + 0.45, 0); out(e[0], e[1], e[2], rs * 1.2, 0.35, rs * 1.2, dark[0], dark[1], dark[2], 1, 0, 0, 0, 1, kind); }
}

// A Japanese house: walls of dark timber, white plaster or modern siding, sliding windows, a grey
// kawara roof (hipped or gabled), and on two storeys a narrow tiled skirt over the ground floor.
// All four walls and every roof slope are drawn, so it reads from either side of a pass.
//   o: { w, dep, storeys, yaw, style, hip, y, s, rng, lit, seed, roofCol, kind, windows }
const STYLES = [
  { wall: C.timber, upper: C.plaster }, { wall: C.timber, upper: C.timber },
  { wall: [0.72, 0.7, 0.64], upper: [0.72, 0.7, 0.64] }, { wall: [0.52, 0.55, 0.57], upper: [0.52, 0.55, 0.57] },
];
function* jhouse(ctx, out, x, d, o) {
  const rng = o.rng, w = o.w, dep = o.dep, st = o.storeys || 1;
  const h = st * 2.8 + 0.2, hh = h + 0.3, rh = dep * (o.hip ? 0.3 : 0.34);
  const F = frame(x, o.y - 0.3, d, o.yaw || 0);
  const s = o.s, kind = o.kind != null ? o.kind : KIND.BUILDING, lit = o.lit || 0;
  const sty = STYLES[o.style || 0];
  const lightOf = (i, j) => lit > 0 && h01(o.seed | 0, i, j) < lit;
  const wantWin = o.windows !== false;
  const wallAt = (tone, toneU, cols, face) => (a, b) => {
    const y = b * hh;
    if (y > hh - 0.35) return mul3(tone, 0.45);                     // shadow under the eaves
    if (y < 0.4) return mul3(C.stone, 0.7);                          // foundation
    const t = y > 3.0 ? toneU : tone;
    if (st > 1 && Math.abs(y - 3.05) < 0.14) return mul3(t, 0.55);
    if (wantWin && cols > 0) {
      const fl = (y - 0.4) / 2.8, iy = fl - Math.floor(fl), row = Math.floor(fl);
      const fxx = a * cols, ix = fxx - Math.floor(fxx), col = Math.floor(fxx);
      if (ix > 0.18 && ix < 0.82 && iy > 0.22 && iy < 0.78) return lightOf(row + face * 10, col) ? { c: LIT, light: true } : (face === 0 && row === 0 && col === 1 ? mul3(C.timber, 0.8) : C.glass);
    }
    return jitter(t, rng, 0.03);
  };
  const cols = Math.max(2, Math.floor(w / 2.4));
  const X = F.V(1, 0, 0), Y = [0, 1, 0];
  yield* quad(out, F.P(-w / 2, 0, dep / 2), X, Y, w, hh, s, wallAt(faceTone(sty.wall, F.fx, F.fz), faceTone(sty.upper, F.fx, F.fz), cols, 0), kind, rng);
  yield* quad(out, F.P(w / 2, 0, -dep / 2), F.V(-1, 0, 0), Y, w, hh, s, wallAt(faceTone(sty.wall, -F.fx, -F.fz), faceTone(sty.upper, -F.fx, -F.fz), cols, 1), kind, rng);
  for (const sg of [-1, 1]) {
    const tone = faceTone(sty.wall, sg * F.ex, sg * F.ez), toneU = faceTone(sty.upper, sg * F.ex, sg * F.ez);
    const fill = wallAt(tone, toneU, 1, 2 + sg);
    const top = o.hip ? hh : hh + rh;
    yield* quad(out, F.P(sg * w / 2, 0, sg * dep / 2), F.V(0, 0, -sg), Y, dep, top, s, (a, b) => {
      const y = b * top;
      if (y > hh) { if (Math.abs(a - 0.5) * 2 > 1 - (y - hh) / rh) return null; return mul3(toneU, 0.92); }
      return fill(a, y / hh);
    }, kind, rng);
  }
  const rc = o.roofCol || C.tile;
  if (st > 1) {
    // the skirt roof over the ground floor, front and both ends
    const sc = roofTone(rc, X, F.V(0, 0.45, -0.9));
    yield* quad(out, F.P(-w / 2 - 0.3, 2.95, dep / 2 + 0.85), X, F.V(0, 0.45, -0.9), w + 0.6, 1.0, s, () => jitter(sc, rng, 0.05), kind, rng);
    for (const sg of [-1, 1]) {
      const u = F.V(0, 0, -1), v = F.V(-sg * 0.9, 0.45, 0);
      yield* quad(out, F.P(sg * (w / 2 + 0.85), 2.95, dep / 2 + 0.3), u, v, dep + 0.6, 1.0, s, () => jitter(roofTone(rc, u, v), rng, 0.05), kind, rng);
    }
  }
  yield* roof(out, F, w, dep, hh, rh, o.hip, rc, s, kind, rng);
}

// A torii: two vermilion pillars with black feet, the tie beam (nuki) through them, and the black
// top lintel (kasagi) over a vermilion one, its ends swept up. Struts throughout (round, so the gate
// reads from any angle). H is the height to the top of the lintel.
// A thick straight member: like kit strut() but with its pieces overlapping, so a pillar a few
// pixels wide reads as one solid round beam, not a row of beads.
function beam(out, ax, ay, az, bx, by, bz, r, c, n, alpha, kind) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz) || 1e-6;
  const q = quatXTo(dx / len, dy / len, dz / len), sl = (len / n) * 0.62;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    out(ax + dx * t, ay + dy * t, az + dz * t, Math.max(sl, r), r, r, c[0], c[1], c[2], alpha, q[0], q[1], q[2], q[3], kind);
  }
}
function* torii(ctx, out, x, y0, d, H, kind = KIND.BUILDING, minR = 0) {
  const span = H * 0.62, r = Math.max(H * 0.04, minR), z = -d;
  const segs = (len, rr) => clamp(Math.ceil(len / (rr * 2.2)), 2, 120);
  const strut = beam;
  for (const sg of [-1, 1]) {
    const xb = x + sg * span * 0.53, xt = x + sg * span * 0.5;
    strut(out, xb, y0 - 0.2, z, xt, y0 + H * 0.84, z, r, C.vermilion, segs(H * 0.84, r), 1, kind);
    strut(out, xb, y0 - 0.2, z, xb, y0 + H * 0.1, z, r * 1.18, C.black, segs(H * 0.12, r), 1, kind);
  }
  strut(out, x - span * 0.66, y0 + H * 0.66, z, x + span * 0.66, y0 + H * 0.66, z, r * 0.62, C.vermilion, segs(span * 1.3, r * 0.62), 1, kind);
  strut(out, x, y0 + H * 0.66, z, x, y0 + H * 0.84, z, r * 0.5, C.vermilion, 2, 1, kind);
  strut(out, x - span * 0.7, y0 + H * 0.85, z, x + span * 0.7, y0 + H * 0.85, z, r * 0.7, C.vermilion, segs(span * 1.4, r * 0.7), 1, kind);
  // the kasagi: straight in the middle, rising toward its ends
  const yk = y0 + H * 0.93, rk = r * 0.78;
  strut(out, x - span * 0.46, yk, z, x + span * 0.46, yk, z, rk, C.black, segs(span * 0.92, rk), 1, kind);
  for (const sg of [-1, 1]) strut(out, x + sg * span * 0.46, yk, z, x + sg * span * 0.86, yk + H * 0.07, z, rk, C.black, segs(span * 0.4, rk), 1, kind);
  if (out.due()) yield;
}

// A stone lantern (toro): plinth, post, platform, fire box (lit by night), wide cap and finial.
function* lantern(ctx, out, x, y0, d, night, k = 1.2) {
  const z = -d, c = C.stone, kb = KIND.BUILDING;
  const t = (u, v) => shade(c, 0, u, v, 0.6, 0.45);
  const e = (yy, rx, ry, col, kind = kb) => out(x, y0 + yy * k, z, rx * k, ry * k, rx * k, col[0], col[1], col[2], 1, 0, 0, 0, 1, kind);
  e(0.12, 0.42, 0.12, t(0.3, 1));
  strut(out, x, y0 + 0.2 * k, z, x, y0 + 1.0 * k, z, 0.13 * k, t(0, 1), 2, 1, kb);
  e(1.05, 0.34, 0.07, t(0.6, 0.8));
  if (night) { e(1.3, 0.2, 0.18, [1, 0.74, 0.4], KIND.LIGHT); out(x, y0 + 1.3 * k, z + 0.05, 0.9, 0.9, 0.3, 1, 0.74, 0.4, 0.14, 0, 0, 0, 1, KIND.LIGHT); }
  else e(1.3, 0.22, 0.19, t(0.1, 1));
  e(1.58, 0.5, 0.1, t(0.8, 0.6));
  e(1.68, 0.3, 0.08, mul3(c, 0.6));
  e(1.84, 0.08, 0.1, t(0.5, 0.8));
}

// A five-storey pagoda: square tiers of vermilion and white under deep dark eaves, each roof a hip
// frustum on all four sides with its underside in shadow, and a bronze spire of nine rings.
//   o: { H, tiers, s, kind, rng }
function* pagoda5(ctx, out, x, d, y0, o) {
  const tiers = o.tiers || 5, H = o.H, s = o.s, kind = o.kind || KIND.BUILDING, rng = o.rng;
  const spire = H * (tiers > 8 ? 0.08 : 0.26), body = H - spire;
  const B0 = Math.min(H * 0.2, 8);
  const tierH = body / (tiers * 1.12 + 0.3);
  const plat = frame(x, y0, d, 0);
  // the stone platform
  for (let k = 0; k < 4; k++) {
    const F = frame(x, y0 - 0.5, d, k * Math.PI / 2);
    yield* quad(out, F.P(-B0 * 0.75, 0, B0 * 0.75), F.V(1, 0, 0), [0, 1, 0], B0 * 1.5, 1.3, s, () => jitter(faceTone(C.stone, F.fx, F.fz), rng, 0.04), kind, rng);
  }
  void plat;
  let y = y0 + 0.8;
  for (let t = 0; t < tiers; t++) {
    const f = t / tiers;
    const bw = B0 * (1 - 0.42 * f), bwn = B0 * (1 - 0.42 * (t + 1) / tiers);
    const th = tierH * (t === 0 ? 1.15 : 0.9);
    const ew = bw / 2 + bw * 0.5 * (1 - 0.2 * f), rise = Math.max(0.6, tierH * 0.32);
    for (let k = 0; k < 4; k++) {
      const F = frame(x, y, d, k * Math.PI / 2);
      const tone = faceTone(C.vermilion, F.fx, F.fz), wt = faceTone(C.plaster, F.fx, F.fz);
      yield* quad(out, F.P(-bw / 2, 0, bw / 2), F.V(1, 0, 0), [0, 1, 0], bw, th, s, (a, b) => {
        if (b > 0.72) return wt;                                                     // white band under the eaves
        if (Math.abs(a - 0.5) < 0.17 && b < 0.62) return mul3(C.timber, 0.7);         // the door
        return Math.abs(a - 0.5) > 0.45 ? mul3(tone, 0.8) : tone;
      }, kind, rng);
      // the roof slope on this side, and the shadowed underside of the eave
      const u = F.V(1, 0, 0), v = F.V(0, rise, -(ew - bwn / 2));
      yield* trap(out, F.P(-ew, th, ew), u, v, 2 * ew, bwn, Math.hypot(rise, ew - bwn / 2), s, roofTone(C.tile, u, v), kind, rng);
      yield* trap(out, F.P(-ew, th - 0.08, ew), u, F.V(0, 0, -1), 2 * ew, bw, ew - bw / 2, s, mul3(C.timber, 0.55), kind, rng);
    }
    y += th + rise * 0.8;
  }
  // the spire (sorin) and its rings
  const rs = Math.max(0.14, B0 * 0.035, s * 0.4);
  strut(out, x, y - 0.2, -d, x, y + spire, -d, rs, [0.3, 0.25, 0.18], Math.max(3, Math.round(spire / (rs * 4))), 1, kind);
  for (let k = 0; k < 9; k++) out(x, y + spire * (0.25 + 0.06 * k), -d, rs * 2.6, rs * 0.5, rs * 2.6, 0.34, 0.28, 0.2, 1, 0, 0, 0, 1, kind);
  out(x, y + spire, -d, rs * 1.6, rs * 2, rs * 1.6, 0.4, 0.33, 0.2, 1, 0, 0, 0, 1, kind);
}

// Trees
// (season: 0 in flower; 1 in leaf; 2 turning)
const CHERRY_LEAF = [[C.cherry, C.cherryDeep], [[0.2, 0.32, 0.12], [0.13, 0.22, 0.09]], [[0.74, 0.36, 0.12], [0.6, 0.24, 0.1]]];
function* cherry(ctx, out, x, d, y0, rng, k = 1, season = 0) {
  const H = (6 + 3 * rng()) * k, Wc = H * (1.35 + 0.3 * rng());
  const tr = Math.max(0.2, 0.0011 * d) * k;
  const lean = (rng() - 0.5) * 0.8;
  bole(out, x, y0, d, y0 + H * 0.42, BARK.cherry, k, lean);
  for (const sg of [-1, 1]) strut(out, x + lean, y0 + H * 0.4, -d, x + lean + sg * Wc * 0.28, y0 + H * 0.66, -d - (rng() - 0.5), tr * 0.6, BARK.cherry, 2, 1, KIND.TREE);
  const n = Math.max(6, Math.round(treeSplats(out, d, Wc) * 1.1));
  // (a broad dome of five clouds of blossom or leaf, each in strokes: see sprays())
  const lumps = n < 30 ? 1 : 5, cols = CHERRY_LEAF[season], top = mul3(cols[0], 1.03), low = mul3(cols[1], season === 0 ? 0.86 : 0.7);
  for (let i = 0; i < lumps; i++) {
    const f = lumps === 1 ? 0 : i / (lumps - 1) - 0.5;
    const lx = x + lean + f * Wc * 0.62, ly = y0 + H * (0.74 - Math.abs(f) * 0.22 + (i % 2 ? 0.07 : 0)), ld = d + (rng() - 0.5) * Wc * 0.2;
    const lr = Wc * (lumps === 1 ? 0.5 : 0.25);
    yield* sprays(out, lx, ly, ld, lr, lr * 0.62, lr * 0.85, n / lumps, top, low, rng, 0);
  }
}
function* persimmon(ctx, out, x, d, y0, rng) {
  const H = 5 + 2.5 * rng(), Wc = H * 0.85;
  bole(out, x, y0, d, y0 + H * 0.5, BARK.grey, 0.9, 0.3);
  const n = Math.max(6, Math.round(treeSplats(out, d, Wc) * 0.8));
  const cy = y0 + H * 0.72;
  yield* sprays(out, x + 0.3, cy, d, Wc * 0.5, H * 0.28, Wc * 0.45, n, [0.3, 0.36, 0.14], [0.1, 0.14, 0.07], rng, 0);
  // the fruit, hanging all over the crown
  const m = 26 + Math.floor(rng() * 20), fr = Math.max(0.13, detail(out, d, 0.45));
  for (let i = 0; i < m; i++) {
    let ux = rng() * 2 - 1, uy = rng() * 2 - 1, uz = rng() * 2 - 1;
    const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
    if (uz < 0 && rng() < 0.6) uz = -uz;
    const c = shade(C.persimmon, ux, uy, uz, 0.7, 0.4);
    out(x + 0.3 + ux * Wc * 0.5, cy + uy * H * 0.3, -(d - uz * Wc * 0.45), fr, fr, fr, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.TREE);
  }
}
// A black pine as the gardeners and the sea wind leave it: a leaning trunk in grey-brown plates,
// boughs reaching out from it, and on each a flat pad of needles standing up, lit along its top
// and dark beneath, with the bough and the sky showing between one pad and the next.
function* pine(ctx, out, x, d, y0, rng) {
  const H = 6 + 5 * rng(), lean = (rng() - 0.5) * 3;
  const tr = Math.max(0.2, 0.0011 * d);
  bole(out, x, y0, d, y0 + H * 0.5, BARK.pine, 1, lean * 0.5);
  strut(out, x + lean * 0.5, y0 + H * 0.5, -d, x + lean, y0 + H * 0.88, -d, tr * 0.75, BARK.pine, 3, 1, KIND.TREE);
  const pads = 3 + Math.floor(rng() * 3), n = Math.max(6, Math.round(treeSplats(out, d, H * 0.6) * 0.8));
  for (let i = 0; i < pads; i++) {
    const t = 0.45 + 0.55 * (i / (pads - 1 || 1));
    const px = x + lean * t + (rng() - 0.5) * H * 0.5, py = y0 + H * t + 0.3, rr = H * (0.24 - 0.1 * t) + 0.6, pd = d + (rng() - 0.5) * 1.5;
    if (n >= 40) strut(out, x + lean * t, y0 + H * t - 0.4, -d, px, py - rr * 0.16, -pd, tr * 0.42, mul3(BARK.pine, 0.85), 2, 1, KIND.TREE);
    yield* sprays(out, px, py, pd, rr, rr * 0.26, rr * 0.8, n / pads + 3, [0.2, 0.31, 0.15], [0.045, 0.085, 0.055], rng, 1);
  }
}
function* treeOf(ctx, out, t, d, y, rng) {
  const x = t.wx - ctx.x0;
  switch (t.type) {
    case 'bamboo': yield* bamboo(ctx, out, x, d, { rng, height: 9 + 5 * rng(), width: 5 + 5 * rng(), y }); break;
    case 'persimmon': yield* persimmon(ctx, out, x, d, y, rng); break;
    case 'pine': yield* pine(ctx, out, x, d, y, rng); break;
    case 'cherry': yield* cherry(ctx, out, x, d, y, rng); break;
    case 'cedar': yield* conifer(ctx, out, x, d, { rng, height: 18 + 9 * rng(), width: 4.5 + 2 * rng(), color: C.cedar, y }); break;
    default: {
      // a garden broadleaf: a trunk, and three clouds of leaf in strokes
      const H = 8 + 5 * rng(), n = Math.max(6, treeSplats(out, d, H * 0.9)), base = jitter([0.15, 0.25, 0.11], rng, 0.1);
      if (n > 20) strut(out, x, y - 0.2, -d, x, y + H * 0.45, -d, Math.max(0.15, 0.0006 * d), C.bark, 2, 1, KIND.TREE);
      if (n < 30) yield* sprays(out, x, y + H * 0.62, d, H * 0.45, H * 0.36, H * 0.4, n, mul3(base, 1.5), mul3(base, 0.6), rng, 0);
      else for (const [fx, fy, fr] of [[-0.2, 0.55, 0.3], [0.2, 0.6, 0.3], [0, 0.78, 0.3]]) yield* sprays(out, x + fx * H, y + H * fy, d, H * fr, H * fr * 0.7, H * fr * 0.85, n / 3, mul3(base, 1.5), mul3(base, 0.6), rng, 0);
    }
  }
}
// Carp streamers (koinobori) on a tall pole: the five-coloured streamer, then a black carp, a red one
// and a blue one, blowing out along the line (MOVE.FLAG). k scales the whole thing.
function* koinobori(ctx, out, x, y0, d, seed, k = 1, kind = KIND.OTHER) {
  const r = makeRng(seed);
  const Hp = (10 + 3 * r()) * k, dir = r() < 0.5 ? 1 : -1, z = -d;
  strut(out, x, y0 - 0.2, z, x, y0 + Hp, z, Math.max(0.1 * k, 0.0005 * d), [0.7, 0.7, 0.68], Math.max(3, Math.round(Hp / 2)), 1, kind);
  out(x, y0 + Hp + 0.2 * k, z, 0.2 * k, 0.2 * k, 0.2 * k, 0.8, 0.64, 0.2, 1, 0, 0, 0, 1, kind);
  const fish = [
    { len: 5.2, c: [0.8, 0.8, 0.78], stripes: true },
    { len: 5.5, c: [0.09, 0.09, 0.12] }, { len: 4.4, c: [0.78, 0.15, 0.1] }, { len: 3.6, c: [0.12, 0.26, 0.64] },
  ];
  let y = y0 + Hp - 0.5 * k;
  for (const f of fish) {
    const L = f.len * k, n = 7, ph = r() * 6;
    const rb = 0.42 * k * (f.len / 5.5);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const px = x + dir * (0.3 * k + t * L), py = y - 0.12 * L * t * t + 0.12 * k * Math.sin(t * 5 + ph);
      const rr = rb * (f.stripes ? 0.6 : 1 - 0.45 * t);
      let c = f.c;
      if (f.stripes) c = [[0.12, 0.3, 0.7], [0.78, 0.15, 0.1], [0.8, 0.8, 0.78], [0.14, 0.5, 0.2], [0.8, 0.66, 0.1]][i % 5];
      else if (i % 2) c = mul3(c, 0.8);
      out(px, py, z, L / n * 0.72, rr, rr * 0.9, c[0], c[1], c[2], 1, 0, 0, 0, 1, kind, MOVE.FLAG);
    }
    if (!f.stripes) {
      // eyes either side of the head, and the forked tail
      for (const sz of [-1, 1]) out(x + dir * (0.55 * k), y + 0.05 * k, z + sz * rb * 0.85, rb * 0.32, rb * 0.32, rb * 0.12, 0.8, 0.8, 0.78, 1, 0, 0, 0, 1, kind, MOVE.FLAG);
      for (const sy of [-1, 1]) out(x + dir * (0.3 * k + L * 1.02), y - 0.12 * L + sy * rb * 0.45, z, L * 0.08, rb * 0.42, rb * 0.15, f.c[0], f.c[1], f.c[2], 1, 0, 0, 0, 1, kind, MOVE.FLAG);
    }
    y -= 1.35 * k;
  }
  if (out.due()) yield;
}

// A bank of vending machines facing the line: lit display fronts (lights, day and night) over a
// dark dispensing slot, painted bodies on the sides and top.
function* vending(ctx, out, x, y0, d, seed) {
  const r = makeRng(seed), n = 2 + Math.floor(r() * 3), z = -d, kb = KIND.BUILDING;
  const bodies = [[0.72, 0.1, 0.08], [0.1, 0.25, 0.6], [0.76, 0.76, 0.74], [0.14, 0.45, 0.22], [0.76, 0.76, 0.74]];
  const goods = [[1, 0.5, 0.4], [0.55, 0.8, 1], [1, 0.97, 0.7], [1, 0.75, 0.4], [0.6, 1, 0.7]];
  for (let k = 0; k < n; k++) {
    const bx = x + (k - (n - 1) / 2) * 1.08, body = bodies[Math.floor(r() * bodies.length)];
    // the front: display window with rows of goods (all light), slot below
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) {
      const lit = j > 0;
      const c = lit ? (r() < 0.55 ? [0.9, 0.97, 1] : goods[Math.floor(r() * goods.length)]) : mul3(body, 0.8);
      out(bx - 0.32 + i * 0.32, y0 + 0.35 + j * 0.42, z + 0.42, 0.17, 0.22, 0.04, c[0], c[1], c[2], 1, 0, 0, 0, 1, lit ? KIND.LIGHT : kb);
    }
    out(bx, y0 + 0.1, z + 0.42, 0.5, 0.14, 0.04, 0.12, 0.12, 0.13, 1, 0, 0, 0, 1, kb);
    // sides, back and top in the body colour
    for (const sx of [-1, 1]) for (let j = 0; j < 4; j++) {
      const c = faceTone(body, sx, 0);
      out(bx + sx * 0.5, y0 + 0.25 + j * 0.45, z, 0.04, 0.26, 0.4, c[0], c[1], c[2], 1, 0, 0, 0, 1, kb);
    }
    for (let j = 0; j < 4; j++) { const c = mul3(body, 0.6); out(bx, y0 + 0.25 + j * 0.45, z - 0.4, 0.5, 0.26, 0.04, c[0], c[1], c[2], 1, 0, 0, 0, 1, kb); }
    const ct = shade(body, 0, 1, 0, 0.6, 0.4);
    out(bx, y0 + 1.9, z, 0.52, 0.05, 0.44, ct[0], ct[1], ct[2], 1, 0, 0, 0, 1, kb);
  }
  if (out.due()) yield;
}

// ---------------------------------------------------------------------------------------------
// People and animals. Each is a dozen or so shaped, oriented splats: ellipsoids for trunk, head, hat
// and load, overlapping beams for limbs (never thinner than the GPU can draw at that distance). They
// are drawn well over life size, the more so the further out they stand (figK: 1.7x at 40 m, 2.2x at
// 100 m, 2.5x from 145 m), because a life-size person 80 m from the window is twenty pixels tall and
// reads as a speck. All of them answer the beat by hand (MOVE.FLASH, through moveOut); a riding
// cyclist is MOVE.RIDE.
//   A figure's own frame: u along its heading, h up, v across. yaw 0 faces along the line (+x),
//   pi/2 faces away from it, -pi/2 faces the train.
// ---------------------------------------------------------------------------------------------
const SHIRTS = [[0.18, 0.26, 0.5], [0.76, 0.75, 0.7], [0.66, 0.24, 0.22], [0.7, 0.4, 0.46], [0.2, 0.42, 0.5], [0.62, 0.5, 0.26]];
const SKIN = [0.68, 0.51, 0.4], HAIR = [0.07, 0.06, 0.06], STRAW = [0.74, 0.64, 0.4], TROUS = [0.13, 0.14, 0.2];
const WOODC = [0.42, 0.33, 0.22], WHITE = [0.78, 0.78, 0.75], INDIGO = [0.14, 0.18, 0.42];
const UMBRELLAS = [[0.78, 0.16, 0.14], [0.8, 0.66, 0.1], [0.2, 0.42, 0.74], [0.78, 0.45, 0.58], [0.76, 0.76, 0.74]];
const KIMONO = [[0.7, 0.36, 0.5], [0.42, 0.3, 0.6], [0.2, 0.45, 0.5], [0.72, 0.5, 0.2], [0.24, 0.3, 0.56]];
const LANTERN = [1, 0.74, 0.4];
function figK(d) { return clamp(1.4 + d / 130, 1.7, 2.5); }
// For scripts that look for the figures: globalThis.__fujiLog(what, worldX, distance), if set.
function logFig(ctx, what, wx, d, extra) { const f = globalThis.__fujiLog; if (f && wx >= ctx.x0 && wx < ctx.x0 + ctx.length) f(what, wx, d, extra); }

function fig(ctx, out, wx, y, d, yaw, k, move = MOVE.FLASH) {
  const B = moveOut(out, move), ca = Math.cos(yaw), sa = Math.sin(yaw), x0 = wx - ctx.x0, kind = KIND.OTHER;
  const rmin = 0.00065 * d, qy = quatYaw(yaw);
  const P = (u, h, v) => [x0 + (u * ca - v * sa) * k, y + h * k, -(d + (u * sa + v * ca) * k)];
  const V = (u, h, v) => [u * ca - v * sa, h, -(u * sa + v * ca)];
  // an ellipsoid with radii along the heading, up and across
  const E = (p, ru, rh, rv, c, q = qy) => B(p[0], p[1], p[2], ru * k, rh * k, rv * k, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], kind);
  // an ellipsoid whose first axis lies along (du, dh) in the figure's own upright plane: radii along
  // that axis, square to it in the plane, and across
  const T = (p, du, dh, ra, rn, rv, c) => { const a = V(du, dh, 0), n = V(-dh, du, 0); E(p, ra, rn, rv, c, quatUV(a[0], a[1], a[2], n[0], n[1], n[2])); };
  // a limb, pole or rod
  const L = (a, b, r, c, n = 2, alpha = 1) => beam(B, a[0], a[1], a[2], b[0], b[1], b[2], Math.max(r * k, rmin), c, n, alpha, kind);
  return { B, P, V, E, T, L, k, rmin };
}

// A person.
//   o: { yaw, k (scale; default figK(d)), size (a child: 0.7), what (name for the log),
//        pose: 'stand' | 'walk' | 'bent' (planting) | 'stoop' | 'bow' | 'sit' | 'crouch' | 'ride',
//        top, legs (colours), robe (a colour: a long skirt in place of legs), sash,
//        hat: 'kasa' (wide straw hat) | 'cap' (close-fitting: hatC) | 'bald' | none (hair), hatC, longHair,
//        arms: 'down' | 'reach' | 'lap' | 'bar' | 'fwd' | 'up' | 'pray',
//        basket (true, or the colour of what is in it), pack (colour), umbrella (colour),
//        tool: 'hoe' | 'staff' | 'broom' | 'rod' | 'tray', lamp (a paper lantern in the hand, by night) }
function* person(ctx, out, wx, y, d, o = {}) {
  if (!inX(ctx, wx, 6)) return;
  const k = (o.k || figK(d)) * (o.size || 1);
  const move = o.move || MOVE.FLASH;
  const { P, E, T, L } = fig(ctx, out, wx, y, d, o.yaw || 0, k, move);
  logFig(ctx, o.what || 'person', wx, d, o.log);
  const top = o.top || SHIRTS[0], leg = o.legs || TROUS, pose = o.pose || 'stand';
  let hu = 0, hh = 0.9, su = 0.02, sh = 1.47, eu = 0.03, eh = 1.67;      // hip, shoulders, head: along the heading, up
  if (pose === 'sit') { hh = 0.2; su = 0.03; sh = 0.72; eu = 0.05; eh = 0.93; E(P(0.24, 0.15, 0), 0.34, 0.15, 0.28, o.robe || leg); }
  else if (pose === 'crouch') { hh = 0.34; su = 0.22; sh = 0.8; eu = 0.33; eh = 0.98; E(P(0.14, 0.24, 0), 0.25, 0.24, 0.25, o.robe || leg); }
  else if (pose === 'ride') {
    hu = -0.14; hh = 0.98; su = 0.14; sh = 1.5; eu = 0.21; eh = 1.7;
    L(P(hu, hh, -0.1), P(0.2, 0.7, -0.12), 0.08, leg, 1); L(P(0.2, 0.7, -0.12), P(0.14, 0.26, -0.12), 0.07, leg, 1);
    L(P(hu, hh, 0.1), P(0.1, 0.62, 0.12), 0.08, leg, 1); L(P(0.1, 0.62, 0.12), P(-0.04, 0.2, 0.12), 0.07, leg, 1);
  } else {
    if (pose === 'bent') { su = 0.5; sh = 1.13; eu = 0.68; eh = 1.08; }
    else if (pose === 'bow') { su = 0.34; sh = 1.36; eu = 0.5; eh = 1.5; }
    else if (pose === 'stoop') { su = 0.2; sh = 1.4; eu = 0.32; eh = 1.57; }
    const st = pose === 'walk' ? 0.24 : 0.03;
    if (o.robe) T(P(0, 0.46, 0), 0, 1, 0.5, 0.2 + st * 0.3, 0.24, o.robe);
    else {
      // (the legs stop short of the ground and end in shoes: a splat shows well beyond its radius,
      // and legs drawn to the ground reach visibly below it)
      for (const sg of [-1, 1]) {
        L(P(0, hh, sg * 0.1), P(-sg * st * 0.85, 0.14, sg * 0.11), 0.085, leg, 3);
        E(P(-sg * st + 0.04, 0.05, sg * 0.11), 0.12, 0.05, 0.07, o.shoes || HAIR);
      }
    }
  }
  // the trunk, from hips to shoulders
  T(P((hu + su) / 2, (hh + sh) / 2 + 0.02, 0), su - hu, sh - hh, Math.hypot(su - hu, sh - hh) / 2 + 0.1, 0.17, 0.23, top);
  if (o.sash) T(P(hu + (su - hu) * 0.22, hh + (sh - hh) * 0.22, 0), su - hu, sh - hh, 0.07, 0.185, 0.245, o.sash);
  const arms = o.arms || (pose === 'bent' ? 'reach' : pose === 'sit' || pose === 'crouch' ? 'lap' : pose === 'ride' ? 'bar' : 'down');
  for (const sg of [-1, 1]) {
    const a = P(su - 0.02, sh - 0.05, sg * 0.25);
    const b = arms === 'reach' ? P(su + 0.12, Math.max(0.12, sh - 0.95), sg * 0.17)
      : arms === 'lap' ? P(su + 0.3, sh - 0.4, sg * 0.16)
      : arms === 'bar' ? P(0.44, 1.06, sg * 0.2)
      : arms === 'fwd' ? P(su + 0.44, sh - 0.3, sg * 0.2)
      : arms === 'up' ? P(su + 0.16, sh + 0.2, sg * 0.24)
      : arms === 'pray' ? P(su + 0.3, sh - 0.12, sg * 0.05)
      : P(su + 0.07, sh - 0.6, sg * 0.27);
    L(a, b, 0.06, top);
  }
  E(P(eu, eh, 0), 0.13, 0.135, 0.125, SKIN);
  // what is on the head tips forward with it
  const tilt = pose === 'bent' ? 0.6 : pose === 'bow' ? 0.5 : pose === 'stoop' ? 0.2 : 0;
  const hx = Math.sin(tilt), hy = Math.cos(tilt);
  if (o.hat === 'kasa') {
    const hc = o.hatC || STRAW;
    T(P(eu + hx * 0.1, eh + hy * 0.1, 0), hy, -hx, 0.38, 0.055, 0.38, hc);
    T(P(eu + hx * 0.17, eh + hy * 0.17, 0), hy, -hx, 0.18, 0.075, 0.18, mul3(hc, 0.9));
  } else if (o.hat === 'cap') T(P(eu + hx * 0.07, eh + hy * 0.07, 0), hy, -hx, 0.15, 0.085, 0.145, o.hatC || WHITE);
  else if (o.hat !== 'bald') {
    E(P(eu - 0.025, eh + 0.045, 0), 0.13, 0.11, 0.135, HAIR);
    if (o.longHair) E(P(eu - 0.13, eh - 0.22, 0), 0.06, 0.22, 0.11, HAIR);
  }
  if (o.basket) {
    E(P(su - 0.31, sh - 0.3, 0), 0.17, 0.21, 0.2, [0.56, 0.44, 0.24]);
    if (o.basket !== true) E(P(su - 0.31, sh - 0.08, 0), 0.14, 0.06, 0.17, o.basket);
  }
  if (o.pack) E(P(su - 0.23, sh - 0.22, 0), 0.1, 0.2, 0.17, o.pack);
  if (o.umbrella) {
    L(P(su + 0.2, sh - 0.3, 0.2), P(su + 0.12, sh + 0.62, 0.08), 0.022, [0.2, 0.2, 0.2], 2);
    T(P(su + 0.1, sh + 0.68, 0.05), 1, 0.1, 0.58, 0.14, 0.58, o.umbrella);
    T(P(su + 0.1, sh + 0.8, 0.05), 1, 0.1, 0.26, 0.08, 0.26, mul3(o.umbrella, 0.88));
  }
  if (o.tool === 'hoe') { L(P(su + 0.3, sh - 0.45, 0.2), P(su + 0.95, 0.05, 0.26), 0.028, WOODC, 3); E(P(su + 0.98, 0.07, 0.26), 0.1, 0.05, 0.13, [0.3, 0.3, 0.33]); }
  else if (o.tool === 'staff') L(P(su + 0.3, 0, 0.27), P(su + 0.24, sh + 0.1, 0.27), 0.025, WOODC, 3);
  else if (o.tool === 'broom') { L(P(su + 0.2, sh - 0.25, 0.2), P(su + 0.66, 0.24, 0.24), 0.025, [0.5, 0.42, 0.2], 3); E(P(su + 0.72, 0.14, 0.24), 0.12, 0.15, 0.17, [0.58, 0.48, 0.26]); }
  else if (o.tool === 'tray') E(P(su + 0.36, sh - 0.42, 0), 0.25, 0.06, 0.2, C.youngRice);
  else if (o.tool === 'rod') {
    // a long rod up and out over the water, and the line dropping from its tip
    const tip = P(su + 2.3, sh + 1.45, 0.5);
    L(P(su + 0.25, sh - 0.4, 0.15), tip, 0.018, [0.22, 0.18, 0.12], 6);
    L(tip, P(su + 2.9, 0.1, 0.6), 0.008, [0.7, 0.7, 0.7], 3, 0.7);
  }
  if (o.lamp) {
    // (a rider's lamp rides with it; anybody else's is an ordinary light)
    const p = P(su + 0.36, sh - 0.62, 0.24), s = 0.13 * k, lo = move === MOVE.RIDE ? moveOut(out, move) : out;
    lo(p[0], p[1], p[2], s, s * 1.25, s, LANTERN[0], LANTERN[1], LANTERN[2], 1, 0, 0, 0, 1, KIND.LIGHT);
    lo(p[0], p[1], p[2] + 0.05, s * 6, s * 6, s * 2, LANTERN[0], LANTERN[1], LANTERN[2], 0.14, 0, 0, 0, 1, KIND.LIGHT);
  }
  if (out.due()) yield;
}
// The paddy worker of old: a wide straw hat, bent double to plant or standing with a hoe.
function* farmer(ctx, out, wx, y, d, o) {
  yield* person(ctx, out, wx, y, d, { what: 'farmer', yaw: o.yaw, pose: o.bent ? 'bent' : 'stand', top: o.shirt, hat: 'kasa', tool: !o.bent && o.tool ? 'hoe' : null, k: o.k });
}

// A dog on a lead (a shiba: tan, with a curled tail).
function* dog(ctx, out, wx, y, d, yaw, k) {
  if (!inX(ctx, wx, 4)) return;
  const { P, E, L } = fig(ctx, out, wx, y, d, yaw, k), tan = [0.68, 0.44, 0.2], cream = [0.76, 0.7, 0.58];
  E(P(0, 0.44, 0), 0.3, 0.15, 0.14, tan);
  E(P(0.36, 0.6, 0), 0.13, 0.12, 0.11, tan); E(P(0.48, 0.55, 0), 0.07, 0.06, 0.06, cream);
  for (const v of [-0.06, 0.06]) E(P(0.33, 0.73, v), 0.04, 0.06, 0.035, tan);
  E(P(-0.3, 0.64, 0), 0.08, 0.1, 0.07, cream);
  for (const u of [-0.2, 0.2]) for (const v of [-0.07, 0.07]) L(P(u, 0.4, v), P(u + 0.02, 0, v), 0.04, tan, 1);
  if (out.due()) yield;
}

// A bicycle and its rider, seen best from the side: two wheels as rings of struts, a frame, a front
// basket; by night a lamp. o.ride: it is riding, and every splat of it (lamp too) is MOVE.RIDE, so
// it must stand near its ride cell's middle facing the cell's way (see rideCell). Otherwise it
// stands still and flashes with its rider.
function* cyclist(ctx, out, wx, y, d, o) {
  if (!inX(ctx, wx, 6)) return;
  const move = o.ride ? MOVE.RIDE : MOVE.FLASH, lo = o.ride ? moveOut(out, move) : out;
  const k = o.k || figK(d), { P, E, L } = fig(ctx, out, wx, y, d, o.yaw || 0, k, move);
  const tyre = [0.09, 0.09, 0.1], fc = o.frame || [0.6, 0.62, 0.64];
  for (const cu of [-0.54, 0.54]) for (let i = 0; i < 8; i++) {
    const a0 = (i / 8) * 6.2832, a1 = ((i + 1) / 8) * 6.2832;
    L(P(cu + 0.34 * Math.cos(a0), 0.36 + 0.34 * Math.sin(a0), 0), P(cu + 0.34 * Math.cos(a1), 0.36 + 0.34 * Math.sin(a1), 0), 0.045, tyre, 1);
  }
  L(P(-0.54, 0.36, 0), P(-0.16, 0.9, 0), 0.03, fc, 2); L(P(-0.16, 0.9, 0), P(0.06, 0.34, 0), 0.03, fc, 2);
  L(P(0.06, 0.34, 0), P(0.42, 0.9, 0), 0.03, fc, 2); L(P(-0.54, 0.36, 0), P(0.06, 0.34, 0), 0.028, fc, 2);
  L(P(0.54, 0.36, 0), P(0.4, 1.06, 0), 0.03, fc, 2); L(P(0.4, 1.06, -0.22), P(0.4, 1.06, 0.22), 0.028, tyre, 1);
  E(P(-0.17, 0.95, 0), 0.12, 0.045, 0.08, tyre);
  if (o.basket !== false) E(P(0.68, 0.88, 0), 0.13, 0.11, 0.16, [0.52, 0.52, 0.5]);
  if (o.night) {
    const p = P(0.72, 0.7, 0);
    lo(p[0], p[1], p[2], 0.1 * k, 0.1 * k, 0.1 * k, 1, 0.97, 0.8, 1, 0, 0, 0, 1, KIND.LIGHT);
    lo(p[0], p[1], p[2] + 0.05, 0.6 * k, 0.6 * k, 0.25 * k, 1, 0.97, 0.8, 0.15, 0, 0, 0, 1, KIND.LIGHT);
  }
  yield* person(ctx, out, wx, y, d, { ...o, k, move, pose: 'ride', basket: false, what: o.what || 'cyclist', log: { ride: !!o.ride, dir: Math.cos(o.yaw || 0) > 0 ? 1 : -1 } });
}

// A two-wheeled handcart (riyaka) and the farmer pulling it: a low bed with a load, rail sides, two
// spoked wheels, the handles running forward to the puller.
function* handcart(ctx, out, wx, y, d, o) {
  if (!inX(ctx, wx, 8)) return;
  // (the cart is a rigid thing: nothing on the beat; the farmer pulling it flashes)
  const k = o.k || figK(d), yaw = o.yaw || 0, { P, E, L } = fig(ctx, out, wx, y, d, yaw, k, MOVE.STILL);
  const steel = [0.36, 0.38, 0.4], tyre = [0.09, 0.09, 0.1];
  E(P(-0.3, 0.64, 0), 0.86, 0.13, 0.47, [0.42, 0.36, 0.28]);
  E(P(-0.3, 1.0, 0), 0.66, 0.27, 0.4, o.load || C.youngRice);
  for (const v of [-0.47, 0.47]) {
    L(P(-1.12, 0.9, v), P(0.52, 0.9, v), 0.028, steel, 3);
    for (const u of [-1.12, 0.52]) L(P(u, 0.6, v), P(u, 0.9, v), 0.028, steel, 1);
    for (let i = 0; i < 8; i++) {
      const a0 = (i / 8) * 6.2832, a1 = ((i + 1) / 8) * 6.2832;
      L(P(-0.3 + 0.37 * Math.cos(a0), 0.38 + 0.37 * Math.sin(a0), v * 1.12), P(-0.3 + 0.37 * Math.cos(a1), 0.38 + 0.37 * Math.sin(a1), v * 1.12), 0.035, tyre, 1);
    }
    L(P(0.52, 0.7, v * 0.7), P(1.5, 0.96, v * 0.7), 0.028, steel, 3);
  }
  L(P(1.5, 0.96, -0.33), P(1.5, 0.96, 0.33), 0.028, steel, 1);
  const ca = Math.cos(yaw), sa = Math.sin(yaw);
  yield* person(ctx, out, wx + 1.22 * k * ca, y, d + 1.22 * k * sa, { what: 'handcart', yaw, k, pose: 'walk', top: o.top, hat: 'kasa', arms: 'down' });
}

// A kei truck: the small white pick-up of every Japanese farm. A cab with dark glass, a low bed with
// drop sides and a load, four wheels; all five faces of each box, so it reads from either side.
//   o: { k, yaw (0 = nose along +x), seed, body, load (colour), night }
function* keiTruck(ctx, out, wx, y, d, o) {
  if (!inX(ctx, wx, 9)) return;
  const k = o.k, yaw = o.yaw || 0, rng = makeRng(o.seed), kind = KIND.OTHER;
  const ca = Math.cos(yaw), sa = Math.sin(yaw), x0 = wx - ctx.x0;
  const Pt = (a, h, b) => [x0 + (a * ca - b * sa) * k, y + h * k, -(d + (a * sa + b * ca) * k)];
  const Vt = (a, b) => [a * ca - b * sa, 0, -(a * sa + b * ca)];
  const s = Math.max(0.15 * k, detail(out, d, 0.9));
  const body = o.body || WHITE, glass = [0.13, 0.16, 0.2], dark = [0.1, 0.1, 0.11], UP = [0, 1, 0];
  const qy = quatYaw(yaw);
  logFig(ctx, 'truck', wx, d);
  // a box from a0 to a1 along the truck, h0 to h1 high, hw either side; col(face, a, b) -> colour
  function* box(a0, a1, h0, h1, hw, col) {
    const la = (a1 - a0) * k, lh = (h1 - h0) * k, lw = 2 * hw * k;
    const faces = [[Pt(a0, h0, -hw), Vt(1, 0), la, 0, -1, 0], [Pt(a1, h0, hw), Vt(-1, 0), la, 0, 1, 1], [Pt(a1, h0, -hw), Vt(0, 1), lw, 1, 0, 2], [Pt(a0, h0, hw), Vt(0, -1), lw, -1, 0, 3]];
    for (const [o0, u, lu, na, nb, id] of faces) {
      const n = Vt(na, nb), tone = faceTone(body, n[0], n[2]);
      yield* quad(out, o0, u, UP, lu, lh, s, (a, b) => col(id, a, b, tone), kind, rng);
    }
    const tt = mul3(body, 0.98);
    yield* quad(out, Pt(a0, h1, -hw), Vt(1, 0), Vt(0, 1), la, lw, s, (a, b) => col(4, a, b, tt), kind, rng);
  }
  // wheels and the dark underside
  for (const a of [-1.12, 1.12]) for (const b of [-0.68, 0.68]) { const p = Pt(a, 0.29, b); out(p[0], p[1], p[2], 0.29 * k, 0.29 * k, 0.11 * k, dark[0], dark[1], dark[2], 1, qy[0], qy[1], qy[2], qy[3], kind); }
  { const p = Pt(0, 0.44, 0); out(p[0], p[1], p[2], 1.55 * k, 0.1 * k, 0.6 * k, dark[0], dark[1], dark[2], 1, qy[0], qy[1], qy[2], qy[3], kind); }
  // the bed and its load
  yield* box(-1.68, 0.58, 0.5, 0.95, 0.72, (id, a, b, tone) => (id === 4 ? mul3(body, 0.55) : tone));
  if (o.load) {
    const p = Pt(-0.55, 1.2, 0), c = shade(o.load, 0, 0.7, 0.5, 0.7, 0.4);
    out(p[0], p[1], p[2], 0.95 * k, 0.3 * k, 0.56 * k, c[0], c[1], c[2], 1, qy[0], qy[1], qy[2], qy[3], kind);
    for (const a of [-1.15, -0.55, 0.05]) { const q = Pt(a, 1.3, -0.2); const c2 = jitter(o.load, rng, 0.15); out(q[0], q[1], q[2], 0.3 * k, 0.24 * k, 0.4 * k, c2[0], c2[1], c2[2], 1, qy[0], qy[1], qy[2], qy[3], kind); }
  }
  // the cab: glass round the upper half
  yield* box(0.58, 1.68, 0.5, 1.8, 0.72, (id, a, b, tone) => {
    if (id === 4) return tone;
    if (b > 0.52 && b < 0.9) {
      if (id === 2) return a > 0.1 && a < 0.9 ? glass : tone;                    // windscreen
      if (id === 3) return a > 0.2 && a < 0.8 ? glass : tone;                    // rear window
      return (id === 0 ? a > 0.3 && a < 0.92 : a > 0.08 && a < 0.7) ? glass : tone; // door windows
    }
    if (id === 2 && b < 0.3 && b > 0.12 && Math.abs(a - 0.5) > 0.28) return o.night ? { c: [1, 0.97, 0.82], light: true } : [0.7, 0.7, 0.62];
    return tone;
  });
  if (o.night) for (const b of [-0.6, 0.6]) { const p = Pt(-1.7, 0.7, b); out(p[0], p[1], p[2], 0.09 * k, 0.09 * k, 0.09 * k, 1, 0.1, 0.06, 1, 0, 0, 0, 1, KIND.LIGHT); }
  if (out.due()) yield;
}

// A tall narrow banner on a pole (nobori), fluttering.
function* nobori(ctx, out, wx, y, d, k, c) {
  if (!inX(ctx, wx, 3)) return;
  const x = wx - ctx.x0, z = -d, pr = Math.max(0.035 * k, 0.0006 * d);
  strut(out, x, y - 0.1, z, x, y + 4.3 * k, z, pr, [0.5, 0.42, 0.28], 5, 1, KIND.OTHER);
  strut(out, x, y + 4.2 * k, z, x + 0.62 * k, y + 4.2 * k, z, pr, [0.5, 0.42, 0.28], 1, 1, KIND.OTHER);
  for (let i = 0; i < 6; i++) {
    const cc = i === 1 || i === 4 ? WHITE : c;
    out(x + 0.34 * k, y + (3.9 - i * 0.52) * k, z, 0.27 * k, 0.33 * k, Math.max(0.03, 0.0004 * d), cc[0], cc[1], cc[2], 1, 0, 0, 0, 1, KIND.OTHER, MOVE.FLAG);
  }
  if (out.due()) yield;
}

// A portable shrine (mikoshi) on its two carrying poles, shouldered by six bearers in white coats
// and headbands: black lacquer and gold under a wide roof with a gold bird on top.
function* mikoshi(ctx, out, wx, y, d, yaw, k, night) {
  if (!inX(ctx, wx, 12)) return;
  const { P, E, T, L } = fig(ctx, out, wx, y, d, yaw, k, MOVE.STILL);    // the shrine is rigid, nothing on the beat; its bearers flash
  const gold = [0.8, 0.62, 0.16], lac = [0.09, 0.07, 0.07], red = C.vermilion;
  for (const v of [-0.42, 0.42]) L(P(-2.0, 1.5, v), P(2.0, 1.5, v), 0.05, red, 8);
  E(P(0, 1.68, 0), 0.52, 0.13, 0.52, lac);
  E(P(0, 2.02, 0), 0.36, 0.3, 0.36, gold);
  E(P(0, 2.0, 0), 0.38, 0.08, 0.38, red);
  T(P(0, 2.4, 0), 1, 0, 0.72, 0.12, 0.72, lac);
  E(P(0, 2.52, 0), 0.34, 0.12, 0.34, lac);
  for (const u of [-0.66, 0.66]) for (const v of [-0.66, 0.66]) E(P(u, 2.42, v), 0.1, 0.09, 0.1, gold);
  E(P(0, 2.74, 0), 0.13, 0.15, 0.1, gold);
  const ca = Math.cos(yaw), sa = Math.sin(yaw);
  let n = 0;
  for (const u of [-1.6, -0.95, 1.6]) for (const v of [-0.44, 0.44]) {
    const band = (n++ % 2) ? WHITE : [0.2, 0.3, 0.62];
    yield* person(ctx, out, wx + (u * ca - v * sa) * k, y, d + (u * sa + v * ca) * k, { what: 'shrine', yaw, k, pose: 'walk', top: WHITE, legs: SKIN, sash: [0.16, 0.22, 0.5], hat: 'cap', hatC: band, arms: 'up', lamp: night && u > 0 && v < 0 });
  }
}

// A picnic under the blossom: a coloured sheet lying in the ground, people sitting round it, a box
// or two of food, somebody standing; by night a paper lantern on a pole.
const SHEETS = [[0.12, 0.32, 0.7], [0.12, 0.32, 0.7], [0.74, 0.18, 0.16], [0.78, 0.5, 0.58], [0.2, 0.5, 0.3]];
function* picnic(ctx, out, W, wx, d, seed, night) {
  if (!inX(ctx, wx, 12)) return;
  const r = makeRng(seed), k = figK(d) * 1.12, up = 0.34;
  const sw = 3.6 * k, sd = 2.0 * k, sc = SHEETS[Math.floor(r() * SHEETS.length)];
  const yn = W.H(wx, d - sd / 2), yf = W.H(wx, d + sd / 2);
  // the sheet, lying in the slope (and proud of it: the ground's own discs lie in the same plane and
  // would otherwise sort in front of half of it)
  const v = norm3(0, yf - yn, -sd), lv = Math.hypot(yf - yn, sd);
  const tone = shade(sc, 0, v[2] < 0 ? -v[2] : v[2], Math.abs(v[1]), 0.7, 0.4);
  yield* quad(out, [wx - sw / 2 - ctx.x0, yn + up, -(d - sd / 2)], [1, 0, 0], v, sw, lv, Math.max(0.3, detail(out, d, 0.9)), () => jitter(tone, r, 0.04), KIND.OTHER, r);
  const n = 3 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    // (they sit along the far half of the sheet, turned to one another and the line, so the near
    // half shows as the sheet it is)
    const px = wx + ((i + 0.2 + 0.6 * r()) / n - 0.5) * sw * 0.86, pd = d + sd * (0.08 + 0.3 * r()), a = -1.57 + (px < wx ? 0.6 : -0.6);
    const stand = i === 0 && r() < 0.5, kid = !stand && r() < 0.2;
    yield* person(ctx, out, px, W.H(px, pd) + up + 0.04, pd, { what: 'picnic', k, size: kid ? 0.7 : 1, yaw: a + (r() - 0.5) * 0.9, pose: stand ? 'stand' : 'sit', top: SHIRTS[Math.floor(r() * SHIRTS.length)], legs: r() < 0.5 ? TROUS : [0.3, 0.3, 0.36], hat: r() < 0.25 ? 'cap' : null, hatC: r() < 0.5 ? WHITE : [0.7, 0.5, 0.2], longHair: r() < 0.4 });
  }
  // boxes of food and a bottle in the middle
  for (let i = 0; i < 3; i++) {
    const px = wx + (r() - 0.5) * sw * 0.5, pd = d - sd * (0.08 + 0.2 * r()), c = [[0.66, 0.14, 0.12], [0.1, 0.1, 0.1], [0.78, 0.74, 0.5]][i];
    out(px - ctx.x0, W.H(px, pd) + up + 0.14 * k, -pd, 0.2 * k, 0.1 * k, 0.16 * k, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER, MOVE.STILL);
  }
  if (night) {
    const px = wx + sw * 0.55 - ctx.x0, y = W.H(wx + sw * 0.55, d);
    strut(out, px, y, -d, px, y + 2.3 * k, -d, Math.max(0.03 * k, 0.0006 * d), WOODC, 3, 1, KIND.OTHER);
    out(px, y + 2.3 * k, -d, 0.2 * k, 0.26 * k, 0.2 * k, LANTERN[0], LANTERN[1], LANTERN[2], 1, 0, 0, 0, 1, KIND.LIGHT);
    out(px, y + 2.3 * k, -d + 0.05, 1.4 * k, 1.4 * k, 0.5 * k, LANTERN[0], LANTERN[1], LANTERN[2], 0.14, 0, 0, 0, 1, KIND.LIGHT);
  }
  if (out.due()) yield;
}

// Wading birds: egrets (white), now and then a grey heron, and red-crowned cranes (white, with a
// black neck and tail and a red cap). Twice life size and more: a bird is a small thing.
function* egret(ctx, out, wx, y, d, o) {
  if (!inX(ctx, wx, 4)) return;
  const B = moveOut(out, MOVE.FLASH), k = (o.crane ? 2.5 : o.heron ? 2.5 : 2.0) * clamp(0.75 + d / 240, 1, 1.25), kind = KIND.OTHER;
  logFig(ctx, o.crane ? 'crane' : o.heron ? 'heron' : 'bird', wx, d);
  const ca = Math.cos(o.yaw), sa = Math.sin(o.yaw), x0 = wx - ctx.x0;
  const P = (u, h, v) => [x0 + (u * ca - v * sa) * k, y + h * k, -(d + (u * sa + v * ca) * k)];
  const body = o.heron ? [0.5, 0.52, 0.56] : [0.8, 0.8, 0.78], neck = o.crane ? [0.1, 0.1, 0.11] : body;
  const S = (a, b, r, c, n = 1) => beam(B, a[0], a[1], a[2], b[0], b[1], b[2], Math.max(r * k, 0.00065 * d), c, n, 1, kind);
  const tail = P(-0.22, 0.56, 0), chest = P(0.15, 0.72, 0);
  const bc = shade(body, 0, 0.6, 0.6, 0.75, 0.35);
  // the body: a slim breast-heavy spindle tapering to the tail (it was one soft ball 0.5 long, as
  // wide as the bird was tall)
  S(P(-0.1, 0.6, 0), chest, 0.085, bc, 2);
  S(tail, P(-0.06, 0.59, 0), 0.05, mul3(bc, 0.92));
  if (o.crane) S(P(-0.3, 0.55, 0), P(-0.08, 0.6, 0), 0.06, [0.1, 0.1, 0.11]);   // the black bustle
  const n1 = P(0.17, 0.74, 0), n2 = o.hunch ? P(0.12, 0.9, 0) : P(0.24, 1.02, 0), hd = o.hunch ? P(0.2, 0.95, 0) : P(0.2, 1.17, 0);
  S(n1, n2, 0.04, neck, 2); S(n2, hd, 0.035, neck, 1);
  B(hd[0], hd[1], hd[2], 0.065 * k, 0.05 * k, 0.05 * k, body[0], body[1], body[2], 1, 0, 0, 0, 1, kind);
  if (o.crane) { const c = P(0.19, 1.22, 0); B(c[0], c[1], c[2], 0.04 * k, 0.025 * k, 0.04 * k, 0.74, 0.12, 0.1, 1, 0, 0, 0, 1, kind); }
  const bill = P(o.hunch ? 0.4 : 0.38, o.hunch ? 0.92 : 1.14, 0);
  S(hd, bill, 0.018, [0.8, 0.6, 0.15]);
  for (const v of [-0.045, 0.045]) S(P(0, 0.56, v), P(0.02, -0.05, v), 0.012, [0.14, 0.14, 0.12], 2);
  if (out.due()) yield;
}

// ---------------------------------------------------------------------------------------------
// The valley: shrines, bridges, bamboo, trees by the stream, mist
// ---------------------------------------------------------------------------------------------
// A shrine on a hillside, one chance every 900 m of pure valley, never in a side valley: a torii at
// the foot, a long flight of stone steps straight up the face with smaller torii over it, stone
// lanterns, and the hall in a clearing among the cedars at the top.
const SHC = 900;
function shrineSite(W, i) {
  return site(W, 'shr', i, () => {
    const r = makeRng(hashInts(W.ws, 801, i));
    if (r() > 0.75) return null;
    const sx = (i + 0.2 + 0.6 * r()) * SHC;
    if (!pure(W, sx, K.VALLEY, 60)) return null;
    const d0 = valleyFoot(W, sx);
    if (gapAt(W, sx, d0 + 40, d0) > 0.05 || gapAt(W, sx, d0 + 120, d0) > 0.3) return null;
    // the top of the steps: where the face has climbed 40-70 m
    const want = 40 + 30 * r();
    let dTop = d0 + 10;
    while (dTop < d0 + 260 && valleyH(W, sx, dTop, d0) < want) dTop += 2;
    return { i, sx, d0, dTop, dT: d0 - 10, H: 11 + 2 * r(), gates: 2 + Math.floor(r() * 3), seed: hashInts(W.ws, 802, i) };
  });
}
function shrinesAround(W, wx, m) {
  const res = [];
  for (let i = Math.floor((wx - m) / SHC); i <= Math.floor((wx + m) / SHC); i++) { const s = shrineSite(W, i); if (s) res.push(s); }
  return res;
}
// On a shrine's flight of steps (the fill paints them, so the flight shows up the face as a pale
// stripe of treads however coarse the fill)?
function onStair(W, wx, d) {
  const i = Math.floor(wx / SHC);
  for (let k = i - 1; k <= i + 1; k++) { const s = shrineSite(W, k); if (s && Math.abs(wx - s.sx) < 2.1 && d > s.d0 - 5 && d < s.dTop + 1) return true; }
  return false;
}
// Kept clear of trees: the steps and the hall's clearing.
function shrineClear(W, wx, d, m = 0) {
  const i = Math.floor(wx / SHC);
  for (let k = i - 1; k <= i + 1; k++) {
    const s = shrineSite(W, k);
    if (!s) continue;
    const dx = Math.abs(wx - s.sx);
    if (dx < 9 + m && d > s.d0 - 14 - m && d < s.dTop + 2) return true;
    if (dx < 14 + m && d > s.dTop - 3 && d < s.dTop + 20) return true;
  }
  return false;
}
function* shrines(ctx, out, W, dLo, dHi) {
  const night = isNight(ctx);
  for (const s of shrinesAround(W, ctx.x0 + ctx.length / 2, ctx.length / 2 + 30)) {
    if (!inX(ctx, s.sx, 30)) continue;
    const x = s.sx - ctx.x0, r = makeRng(s.seed);
    const go = groveOut(out, 2 * (s.i & 1) + 1);
    // the great torii at the foot, and stone lanterns before it
    if (inD(s.dT, dLo, dHi)) yield* torii(ctx, go, x, W.H(s.sx, s.dT), s.dT, s.H);
    for (const dd of [s.dT - 7, s.dT + 4]) {
      if (!inD(dd, dLo, dHi)) continue;
      for (const sg of [-1, 1]) yield* lantern(ctx, go, x + sg * 3.6, W.H(s.sx + sg * 3.6, dd), dd, night, 1.5);
    }
    // the steps: each one a pale tread and a darker riser, lying up the face; stone lanterns
    // along both sides; smaller torii over the flight
    const ps = Math.max(0.55, detail(out, (s.d0 + s.dTop) / 2, 1.1));
    for (let dd = s.d0 - 4; dd < s.dTop; dd += ps) {
      if (!inD(dd, dLo, dHi)) continue;
      const y0 = W.H(s.sx, dd), y1 = W.H(s.sx, dd + ps), rise = Math.max(0.05, y1 - y0);
      const cr = jitter(C.stone, ctx.rng, 0.05), ct = mul3(C.stone, 1.3);
      for (let u = -1.8; u <= 1.81; u += 0.6) {
        out(x + u, y0 + rise * 0.5 + 0.15, -(dd + ps * 0.5), 0.5, rise * 0.4 + 0.08, 0.08, cr[0] * 0.8, cr[1] * 0.8, cr[2] * 0.8, 1, 0, 0, 0, 1, KIND.GROUND);
        out(x + u, y1 + 0.12, -(dd + ps * 0.75), 0.5, 0.06, ps * 0.3, ct[0], ct[1], ct[2], 1, 0, 0, 0, 1, KIND.GROUND);
      }
      if (out.due()) yield;
    }
    for (let k = 0, dd = s.d0 + 6; dd < s.dTop - 4; dd += 11, k++) {
      if (!inD(dd, dLo, dHi)) continue;
      for (const sg of [-1, 1]) yield* lantern(ctx, go, x + sg * 2.5, W.H(s.sx, dd) + 0.1, dd, night, 1.3);
    }
    for (let k = 0; k < s.gates; k++) {
      const dd = s.d0 + (k + 0.6) / (s.gates + 0.4) * (s.dTop - s.d0);
      if (inD(dd, dLo, dHi)) yield* torii(ctx, go, x, W.H(s.sx, dd) - 0.2, dd, 5.2, KIND.BUILDING);
    }
    // the hall in its clearing, and the gravel before it
    const dH = s.dTop + 8;
    if (inD(dH, dLo, dHi)) {
      const y = W.H(s.sx, s.dTop + 1);
      const sr = Math.max(0.3, detail(out, dH, 1.6));
      for (let u = -9; u <= 9; u += 2.4) out(x + u, y + 0.1, -(s.dTop + 1.5), 1.5, 0.1, 1.5, C.gravel[0], C.gravel[1], C.gravel[2], 1, 0, 0, 0, 1, KIND.GROUND);
      yield* jhouse(ctx, go, x, dH, { w: 10, dep: 8, storeys: 1, yaw: 0, style: 1, hip: false, y, s: sr, rng: makeRng(hashInts(s.seed, 6)), roofCol: h01(s.seed, 7, 1) < 0.5 ? [0.3, 0.48, 0.42] : [0.3, 0.2, 0.15], windows: false, seed: s.seed });
      yield* torii(ctx, go, x, y, s.dTop + 2.5, 4.6);
      if (night) for (const sg of [-1, 1]) yield* lantern(ctx, go, x + sg * 4, y, s.dTop + 3, true, 1.2);
    }
    // a priest climbing the steps, a visitor praying at the top, a maiden sweeping at the foot
    const pd = s.d0 + (s.dTop - s.d0) * (0.25 + 0.4 * r());
    if (inD(pd, dLo, dHi)) yield* person(ctx, out, s.sx + 0.4, W.H(s.sx, pd) + 0.15, pd, { what: 'priest', k: figK(pd) * 1.1, yaw: 1.57, pose: 'walk', top: WHITE, robe: [0.42, 0.24, 0.5], hat: 'cap', hatC: HAIR, tool: 'staff' });
    const md = s.dT + 3;
    if (inD(md, dLo, dHi) && r() < 0.8) yield* person(ctx, out, s.sx + 3 + 3 * r(), W.H(s.sx, md), md, { what: 'miko', k: figK(md), yaw: -1.57 + (r() - 0.5), pose: 'stoop', top: WHITE, robe: C.vermilion, longHair: true, tool: 'broom', arms: 'fwd' });
    if (inD(s.dTop + 3, dLo, dHi)) yield* person(ctx, out, s.sx - 1.5, W.H(s.sx, s.dTop + 1), s.dTop + 3, { what: 'prayer', k: figK(s.dTop) * 1.1, yaw: 1.57, pose: 'bow', top: SHIRTS[Math.floor(r() * SHIRTS.length)], arms: 'pray' });
  }
}

// A red arched footbridge over the side valley's stream, its deck along the line, so the window
// sees the arch side on: a curved deck, vermilion posts and rails, a path to either end.
function* bridges(ctx, out, W, dLo, dHi) {
  for (const { i } of cellsAround(ctx, GAPC, GAPC)) {
    const G = gapSite(W, i);
    if (!G || !G.bridge || !inX(ctx, G.gx, 40)) continue;
    if (wOf(W, G.gx, K.VALLEY) < 0.999) continue;
    const d0 = valleyFoot(W, G.gx), bd = streamD(W, G.gx, d0) + streamW(W, G.gx) / 2 + 22 + 10 * h01(G.seed, 1, 1);
    if (!inD(bd, dLo - 6, dHi + 6)) continue;
    const bx = sideX(G, bd) - ctx.x0, span = 15, rise = 2.4, yb = W.H(bx + ctx.x0 - span / 2 - 2, bd) + 0.4;
    const go = groveOut(out, 1 + 2 * (i & 1)), r = Math.max(0.08, 0.0006 * bd), n = 14;
    const Y = (t) => yb + rise * Math.sin(Math.PI * t);
    for (let k = 0; k < n; k++) {
      const t0 = k / n, t1 = (k + 1) / n, xa = bx - span / 2 + span * t0, xb = bx - span / 2 + span * t1;
      // the deck, both its edges, and the dark beam under it
      for (const dz of [-0.9, 0, 0.9]) strutM(go, xa, Y(t0), -(bd + dz), xb, Y(t1), -(bd + dz), dz ? 0.12 : 0.5, mul3(C.timber, 1.4), 1, KIND.BUILDING, 0);
      strutM(go, xa, Y(t0) - 0.35, -(bd - 1), xb, Y(t1) - 0.35, -(bd - 1), 0.22, C.vermilion, 1, KIND.BUILDING, 0);
      for (const dz of [-1.05, 1.05]) strutM(go, xa, Y(t0) + 1.05, -(bd + dz), xb, Y(t1) + 1.05, -(bd + dz), Math.max(r, 0.08), C.vermilion, 1, KIND.BUILDING, 0);
      if (k % 2 === 0) for (const dz of [-1.05, 1.05]) strutM(go, xa, Y(t0), -(bd + dz), xa, Y(t0) + 1.1, -(bd + dz), Math.max(r, 0.08), C.vermilion, 1, KIND.BUILDING, 0);
    }
    for (const sg of [-1, 1]) {
      const px = bx + sg * span / 2;
      for (const dz of [-1.05, 1.05]) strutM(go, px, Y(0) - 0.6, -(bd + dz), px, Y(0) + 1.4, -(bd + dz), 0.14, C.vermilion, 2, KIND.BUILDING, 0);
      // the path off each end along the valley floor
      for (let u = 0; u < 24; u += 1.2) { const wx = px + sg * u + ctx.x0; out(px + sg * u, W.H(wx, bd) + 0.06, -bd, 0.9, 0.05, 0.9, C.path[0], C.path[1], C.path[2], 1, 0, 0, 0, 1, KIND.GROUND); }
    }
    // somebody crossing, or stopped to look at the water
    if (h01(G.seed, 3, 1) < 0.7) yield* person(ctx, out, bx + ctx.x0 + 2, Y(0.62) + 0.1, bd - 0.2, { what: 'bridge', k: figK(bd), yaw: -1.2, pose: 'stand', top: SHIRTS[G.i & 3], umbrella: h01(G.seed, 4, 1) < 0.4 ? UMBRELLAS[G.i % 5] : null });
    if (out.due()) yield;
  }
}

// Bamboo at the foot of the valley's hillside, in groves, drawn whole near the line.
function* bambooFoot(ctx, out, W, dLo, dHi) {
  for (const { i, wx0 } of cellsAround(ctx, 9, 12)) {
    const wx = wx0 + 4.5;
    if (wOf(W, wx, K.VALLEY) < 0.6) continue;
    const d0 = valleyFoot(W, wx);
    if (d0 > 130) continue;
    for (let j = 0; j < 2; j++) {
      const r = makeRng(hashInts(W.ws, 831, i, j));
      const d = d0 + 2 + j * 8 + 4 * r(), tx = wx + (r() - 0.5) * 6;
      if (!inD(d, dLo, dHi) || !inX(ctx, tx, 8)) continue;
      if (noise2(tx / 70, d / 40, W.ws + 651) < 0.5 || gapAt(W, tx, d, d0) > 0.3 || shrineClear(W, tx, d, 6)) continue;
      yield* bamboo(ctx, groveOut(out, 1 + 2 * ((i + j) & 1)), tx - ctx.x0, d, { rng: r, height: 11 + 5 * r(), width: 8 + 4 * r(), y: W.H(tx, d) - 0.2, n: Math.max(8, Math.round(treeSplats(out, d, 12) * 0.7)) });
    }
  }
}

// Trees by the stream and the lane: the season's colour close to the line (cherry in spring, maples
// in autumn), cedars, pines and persimmons; each its own grove group by its place.
function* streamTrees(ctx, out, W, dLo, dHi, matter = 0) {
  for (const { i, wx0 } of cellsAround(ctx, 26, 14)) {
    const r = makeRng(hashInts(W.ws, 841, i));
    if (r() > 0.55) continue;
    const wx = wx0 + 26 * r(), k = kindAt(W, wx);
    if (k === K.COAST || k === K.TOWN) continue;
    let d;
    if (k === K.VALLEY) { const d0 = valleyFoot(W, wx), sd = streamD(W, wx, d0), sw = streamW(W, wx); d = r() < 0.5 ? sd - sw / 2 - 3 - 3 * r() : sd + sw / 2 + 3 + Math.max(0, d0 - sd - 10) * r(); }
    else { d = 27.5 + 2.5 * r(); if (r() < 0.5) continue; }
    if (!inD(d, dLo, dHi) || !inX(ctx, wx, 10) || (k === K.VALLEY && shrineClear(W, wx, d + 60, 20))) continue;
    const se = seasonAt(W, wx), u = r(), y = W.H(wx, d);
    const sp = se === 0 ? (u < 0.6 ? 'cherry' : u < 0.8 ? 'pine' : 'cedar') : se === 2 ? (u < 0.6 ? 'maple' : u < 0.8 ? 'persimmon' : 'cedar') : (u < 0.3 ? 'maple' : u < 0.55 ? 'cherry' : u < 0.8 ? 'pine' : 'cedar');
    const go = groveOut(out, placedGroup(sp === 'pine' || sp === 'cedar', wx, d));
    const x = wx - ctx.x0;
    if (sp === 'cherry') {
      yield* cherry(ctx, go, x, d, y, r, 1.2, se);
      if (matter > 0 && h01(W.ws, 1905, i) < 0.3) {
        // the blossom rising off the tree in a column, spreading a little as it goes
        for (let k = 0; k < 22; k++) {
          const f = (k + r()) / 22, sp2 = 2.5 + 4 * f, c = mix3(C.cherry, [0.8, 0.76, 0.78], f);
          out(x + (r() - 0.5) * sp2, y + 9 + f * 90 * matter, -(d + (r() - 0.5) * sp2 * 0.6), 0.9 + 1.2 * f, 0.9 + 1.2 * f, 0.8 + f, c[0], c[1], c[2], 0.75 - 0.4 * f, 0, 0, 0, 1, KIND.SURREAL, MOVE.VAPOUR);
        }
      }
    } else if (sp === 'maple') yield* maple(ctx, go, x, d, y, r, se);
    else if (sp === 'persimmon') yield* persimmon(ctx, go, x, d, y, r);
    else if (sp === 'pine') yield* pine(ctx, go, x, d, y, r);
    else yield* sugi(ctx, go, x, d, y, r, 20 + 8 * r());
  }
}

// The streams' water, drawn over the fill: the main stream along the valley floor and the side
// streams down the side valleys, with pale gravel at the edges and the light catching ripples (lines
// along the flow, which survive the blur).
function* streamWater(ctx, out, W, dLo, dHi) {
  const x0 = ctx.x0, L = ctx.length;
  const put = (x, y, d, sx, sz, wx, k) => {
    const g = noise2(wx / 7, d / 1.5 + k, W.ws + 691);
    const c = jitter(mix3(C.stream, C.streamLit, smooth(0.5, 0.85, g)), ctx.rng, 0.05);
    out(x, y, -d, sx, 0.03, sz, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.GROUND);
  };
  const st = Math.max(0.7, dLo * 0.015);
  for (let x = st / 2; x < L; x += st) {
    const wx = x0 + x;
    if (wOf(W, wx, K.VALLEY) < 0.5) continue;
    const d0 = valleyFoot(W, wx), sd = streamD(W, wx, d0), sw = streamW(W, wx);
    if (!inD(sd, dLo, dHi)) continue;
    const y = W.H(wx, sd) + 0.06, n = Math.max(2, Math.ceil(sw / (st * 1.1)));
    for (let k = 0; k < n; k++) { const dd = sd - sw / 2 + (k + 0.5) * sw / n; put(x, y, dd, st * 0.8, sw / n * 0.7, wx, k); }
    for (const sg of [-1, 1]) { const c = jitter(C.pebble, ctx.rng, 0.12); out(x, y + 0.06, -(sd + sg * (sw / 2 + 0.25)), st * 0.7, 0.06, 0.35, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.GROUND); }
    if (out.due()) yield;
  }
  for (const { i } of cellsAround(ctx, GAPC, GAPC)) {
    const G = gapSite(W, i);
    if (!G || wOf(W, G.gx, K.VALLEY) < 0.5) continue;
    const d0 = valleyFoot(W, G.gx), sd = streamD(W, G.gx, d0) + streamW(W, G.gx) / 2;
    for (let d = Math.max(sd, dLo); d < Math.min(dHi, d0 + 600); d += Math.max(0.6, d * 0.012)) {
      const wx = sideX(G, d), x = wx - x0;
      if (x < 0 || x >= L) continue;
      const hw = 1.3 + 0.004 * d;
      put(x, W.H(wx, d) + 0.06, d, hw * 0.9, Math.max(0.5, d * 0.009), wx, 0);
      if (out.due()) yield;
    }
  }
}
// Mist lying in the valley's woods and drifting up the side valleys (MOVE.VAPOUR).
function* mist(ctx, out, W, dLo, dHi, cell) {
  for (const { i, wx0 } of cellsAround(ctx, cell, cell)) {
    const r = makeRng(hashInts(W.ws, 851, i, cell));
    const wx = wx0 + cell * r();
    if (wOf(W, wx, K.VALLEY) < 0.7 || noise1(wx / 1800, W.ws + 852) < 0.42) continue;
    const G = gapSite(W, Math.floor(wx / GAPC));
    if (!G) continue;
    const d0 = valleyFoot(W, G.gx), d = d0 + 40 + 500 * Math.pow(r(), 1.3), mx = sideX(G, d) + (r() - 0.5) * 30;
    if (!inD(d, dLo, dHi) || !inX(ctx, mx, 0)) continue;
    const y = W.H(mx, d) + 4 + 8 * r(), s = (10 + 14 * r()) * Math.max(1, d / 250);
    const c = mix3(C.mist, [0.8, 0.8, 0.8], r());
    for (let k = 0; k < 3; k++) out(mx - ctx.x0 + (k - 1) * s * 0.9, y + (r() - 0.5) * s * 0.15, -(d + (r() - 0.5) * s * 0.3), s * (0.7 + 0.4 * r()), s * 0.2, s * 0.5, c[0], c[1], c[2], 0.14 + 0.1 * r(), 0, 0, 0, 1, KIND.OTHER, MOVE.VAPOUR);
  }
  if (out.due()) yield;
}

// Farmhouses: in the side valleys and on the terraces. Heavy roofs, thatched or tiled.
const FHC = 230;
function farmSite(W, i) {
  return site(W, 'farm', i, () => {
    const r = makeRng(hashInts(W.ws, 861, i));
    if (r() > 0.6) return null;
    let wx = (i + 0.2 + 0.6 * r()) * FHC;
    const k = kindAt(W, wx);
    if (wOf(W, wx, k) < 0.9) return null;
    let d;
    if (k === K.VALLEY) {
      const G = gapSite(W, Math.floor(wx / GAPC));
      if (!G) return null;
      const d0 = valleyFoot(W, G.gx);
      d = d0 + 30 + 60 * r(); wx = G.gx + (r() < 0.5 ? -1 : 1) * (14 + 10 * r());
      if (gapAt(W, wx, d, d0) < 0.8) return null;
    } else if (k === K.TERRACE) {
      const row = W.trows[2 + Math.floor(r() * 6)];
      if (!row) return null;
      d = row.D + terrWave(W, wx) + 6;
      if (teaBump(W, wx, d).h > 0.5) return null;
    } else return null;
    return { wx, d, k, w: 10 + 4 * r(), dep: 8 + 2 * r(), thatch: r() < 0.45, seed: hashInts(W.ws, 862, i) };
  });
}
function* farms(ctx, out, W, dLo, dHi) {
  const lit = litShare(ctx);
  for (const { i } of cellsAround(ctx, FHC, 40)) {
    const f = farmSite(W, i);
    if (!f || !inD(f.d, dLo - 8, dHi + 8) || !inX(ctx, f.wx, 16)) continue;
    const r = makeRng(f.seed), y = W.H(f.wx, f.d);
    const go = groveOut(out, placedGroup(false, f.wx, f.d) ^ 1);
    yield* jhouse(ctx, go, f.wx - ctx.x0, f.d, { w: f.w, dep: f.dep, storeys: f.thatch ? 1 : 2, yaw: (r() - 0.5) * 0.1, style: f.thatch ? 1 : Math.floor(r() * 2), hip: true, y, s: Math.max(0.28, detail(out, f.d, 1.9)), rng: r, lit, seed: f.seed, roofCol: f.thatch ? C.thatch : null, thick: f.thatch });
    // a persimmon by the house and, in spring, carp streamers
    const tx = f.wx + f.w * 0.5 + 4, td = f.d - 2;
    if (inD(td, dLo, dHi)) yield* persimmon(ctx, groveOut(out, placedGroup(false, tx, td)), tx - ctx.x0, td, W.H(tx, td), r);
    if (seasonAt(W, f.wx) === 0 && r() < 0.6) yield* koinobori(ctx, out, f.wx - ctx.x0 - f.w * 0.5 - 3, W.H(f.wx - f.w * 0.5 - 3, f.d - 4), f.d - 4, hashInts(f.seed, 5));
    // smoke from the hearth (MOVE.VAPOUR), now and then
    if (r() < 0.4) for (let k = 0; k < 5; k++) out(f.wx - ctx.x0 + 1 + k * 0.6, y + 7 + k * 1.6, -f.d, 0.8 + 0.4 * k, 0.8 + 0.3 * k, 0.8, 0.7, 0.7, 0.7, 0.35 - 0.05 * k, 0, 0, 0, 1, KIND.OTHER, MOVE.VAPOUR);
  }
}

// ---------------------------------------------------------------------------------------------
// Terraces and tea
// ---------------------------------------------------------------------------------------------
// The terrace risers: each a grassy face a metre or so high with almost no area on the map, so the
// fill leaves it out; drawn here as upright pieces along the riser, a lit lip along its top (the
// bund) and a dark edge where it meets the water below.
function* terraceRisers(ctx, out, W, dLo, dHi) {
  const x0 = ctx.x0, L = ctx.length, rows = W.trows;
  for (let k = 0; k < rows.length; k++) {
    const q = rows[k];
    if (q.D + 6 < dLo || q.D - 6 > dHi) continue;
    const st = Math.max(0.6, q.D * 0.01) / Math.min(1, Math.sqrt(out.density));
    for (let x = st / 2; x < L; x += st) {
      const wx = x0 + x;
      if (wOf(W, wx, K.TERRACE) < 0.5) continue;
      const D = q.D + terrWave(W, wx);
      if (!inD(D, dLo, dHi) || teaBump(W, wx, D).h > 0.4) continue;
      const yb = W.H(wx, D - 0.2), yt = W.H(wx, D + 0.9), rise = yt - yb;
      if (rise < 0.2) continue;
      const f = terrField(W, k, wx), wet = k > 0 && terrField(W, k - 1, wx).t === RP.WATER;
      const g = noise2(wx / 9, k * 3.7, W.ws + 671);
      const c = jitter(mix3(C.riser, f.t === RP.STUBBLE || f.t === RP.GOLD ? C.grassDry : C.bundLit, 0.35 * g), ctx.rng, 0.1);
      out(x, (yb + yt) / 2, -(D + 0.35), st * 0.72, rise * 0.34, 0.35, c[0] * 0.85, c[1] * 0.85, c[2] * 0.85, 1, 0, 0, 0, 1, KIND.GROUND);
      const lp = mul3(C.bundLit, 1.1);
      out(x, yt + 0.06, -(D + 0.85), st * 0.72, 0.08, 0.3, lp[0], lp[1], lp[2], 1, 0, 0, 0, 1, KIND.GROUND);
      if (wet) out(x, yb + 0.03, -(D - 0.25), st * 0.72, 0.05, 0.12, 0.12, 0.16, 0.1, 1, 0, 0, 0, 1, KIND.GROUND);
      if (out.due()) yield;
    }
  }
}
// Rice drying on racks (hasa) on the stubble rows in autumn: a long rail on poles, hung with sheaves.
function* hasa(ctx, out, W, dLo, dHi) {
  const so = moveOut(out, MOVE.STILL);
  for (const { i, wx0 } of cellsAround(ctx, 40, 20)) {
    const r = makeRng(hashInts(W.ws, 881, i));
    if (r() > 0.35) continue;
    const wx = wx0 + 40 * r();
    if (wOf(W, wx, K.TERRACE) < 0.9 || seasonAt(W, wx) !== 2) continue;
    const k = 1 + Math.floor(r() * 6), q = W.trows[k];
    if (!q || terrField(W, k, wx).t !== RP.STUBBLE) continue;
    const d = q.D + terrWave(W, wx) + 3;
    if (!inD(d, dLo, dHi) || !inX(ctx, wx, 12)) continue;
    const len = 9 + 6 * r(), y = W.H(wx, d), x = wx - ctx.x0, pr = Math.max(0.06, 0.0007 * d);
    for (let u = 0; u <= len; u += len / 3) strutM(so, x + u, y - 0.1, -d, x + u, y + 2.2, -d, pr, WOODC, 2, KIND.OTHER, MOVE.STILL);
    strutM(so, x, y + 2.0, -d, x + len, y + 2.0, -d, pr, WOODC, 4, KIND.OTHER, MOVE.STILL);
    const sh = Math.max(0.35, detail(out, d, 1.2));
    for (let u = sh * 0.6; u < len; u += sh * 1.2) { const c = jitter(C.riceGold, r, 0.1); so(x + u, y + 1.35, -d, sh * 0.62, 0.62, 0.3, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER); }
    if (out.due()) yield;
  }
}
// Tea clipped into rounded rows following a hill's contours (a dark green corduroy), each row a
// chorus group so the stripes answer the beat in turns; frost fans on poles over the rows.
function* teaRows(ctx, out, W, h, dLo, dHi) {
  const pitch = 2.3, AMt = 2.1;
  const qTop = hillContour(h.wood ? 0.6 : 0.97), qBot = hillContour(0.03);
  const nRows = Math.max(2, Math.floor(((qBot - qTop) * h.rd) / pitch));
  const s = Math.max(0.45, detail(out, h.dc, 1.25));
  const ds = s * 1.3;
  for (let k = 0; k < nRows; k++) {
    const q = qBot - ((k + 0.5) / nRows) * (qBot - qTop);
    const arc = ((h.rx + h.rd) / 2) * q * 2 * AMt;
    const m = Math.max(4, Math.round(arc / ds));
    const mv = chorus(k & 7);
    for (let i = 0; i < m; i++) {
      const a = ((i + 0.5) / m * 2 - 1) * AMt;
      const sa = Math.sin(a), ca = Math.cos(a);
      const px = h.wx + sa * h.rx * q, pd = h.dc - ca * h.rd * q;
      if (!inD(pd, dLo, dHi)) continue;
      const x = px - ctx.x0;
      if (!(x >= 0 && x < ctx.length)) continue;
      if (wOf(W, px, K.TERRACE) < 0.5) continue;
      const y = W.H(px, pd);
      const tx = ca * h.rx, tz = sa * h.rd;
      const qq = quatDir(tx, 0, -tz);
      const lit = 0.65 + 0.35 * Math.max(0, ca) + 0.15 * Math.max(0, -sa);
      const c = jitter(mul3(mix3(C.teaRow, C.teaLit, 0.5 + 0.5 * ca), lit), ctx.rng, 0.08);
      out(x, y + 0.55, -pd, ds * 0.8, 0.55, 0.85, c[0], c[1], c[2], 1, qq[0], qq[1], qq[2], qq[3], KIND.HEDGE, mv);
      if (out.due()) yield;
    }
  }
  // frost fans: a pole, a motor and a small dark fan tilted down at the rows (rigid: MOVE.STILL)
  const nf = Math.round(h.rx / 18);
  for (let j = 0; j < nf; j++) {
    const r = makeRng(hashInts(h.seed, 21, j));
    const a = (r() * 2 - 1) * 1.6, q = hillContour(0.15 + 0.6 * r());
    const px = h.wx + Math.sin(a) * h.rx * q, pd = h.dc - Math.cos(a) * h.rd * q;
    if (!inD(pd, dLo, dHi) || !inX(ctx, px, 2) || surface(W, px, pd).t !== T.TEA || wOf(W, px, K.TERRACE) < 0.5) continue;
    const y = W.H(px, pd), x = px - ctx.x0, pr = Math.max(0.07, 0.0007 * pd), so = moveOut(out, MOVE.STILL);
    strutM(so, x, y, -pd, x, y + 7, -pd, pr, [0.55, 0.55, 0.53], 3, KIND.OTHER, MOVE.STILL);
    so(x, y + 7.1, -pd, 0.35, 0.25, 0.3, 0.3, 0.32, 0.34, 1, 0, 0, 0, 1, KIND.OTHER);
    const qf = quatDir(0, 0.45, 0.9);
    so(x, y + 7.1, -(pd - 0.5), 0.75, 0.75, 0.06, 0.14, 0.15, 0.16, 1, qf[0], qf[1], qf[2], qf[3], KIND.OTHER);
  }
}
function* teaHills(ctx, out, W, dLo, dHi) {
  for (const { i } of cellsAround(ctx, THC, 260)) {
    const h = teaHill(W, i);
    if (!h || h.dc - h.rd > dHi || h.dc + h.rd < dLo) continue;
    if (h.wx + h.rx < ctx.x0 - 5 || h.wx - h.rx > ctx.x0 + ctx.length + 5) continue;
    if (wOf(W, h.wx, K.TERRACE) < 0.3 && wOf(W, h.wx - h.rx, K.TERRACE) < 0.3 && wOf(W, h.wx + h.rx, K.TERRACE) < 0.3) continue;
    yield* teaRows(ctx, out, W, h, dLo, dHi);
  }
}
// Tea pickers in their rows, and farmers in the terraces: bent planting in the flooded fields,
// standing with a hoe in the others; egrets wading.
function* terraceLife(ctx, out, W, dLo, dHi) {
  for (const { i } of cellsAround(ctx, THC, 260)) {
    const h = teaHill(W, i);
    if (!h || h.dc - h.rd > Math.min(dHi, 300) || !inX(ctx, h.wx, h.rx + 20)) continue;
    const qTop = hillContour(0.8), qBot = hillContour(0.04);
    const nRows = Math.max(2, Math.floor(((qBot - qTop) * h.rd) / 2.3));
    const r = makeRng(hashInts(h.seed, 31));
    const groups = 2 + Math.floor(r() * 3);
    for (let g = 0; g < groups; g++) {
      const row = 1 + Math.floor(r() * Math.min(nRows - 1, 14)), a0 = (r() - 0.5) * 1.6, n = 2 + Math.floor(r() * 4);
      const q = qBot - (row / nRows) * (qBot - qTop);
      const dd = h.dc - Math.cos(a0) * h.rd * q, k = figK(dd) * 1.2, da = (1.5 * k) / (((h.rx + h.rd) / 2) * q);
      for (let j = 0; j < n; j++) {
        const a = a0 + (j - (n - 1) / 2) * da, sa = Math.sin(a), ca = Math.cos(a);
        const px = h.wx + sa * h.rx * q, pd = h.dc - ca * h.rd * q;
        const u1 = r(), u2 = r(), u3 = r();
        if (!inD(pd, dLo, dHi) || !inX(ctx, px, 6)) continue;
        const S = surface(W, px, pd);
        if (S.t !== T.TEA || wOf(W, px, K.TERRACE) < 0.9) continue;
        const yaw = Math.atan2(sa * h.rd, ca * h.rx) + (u1 < 0.5 ? 0 : Math.PI) + 0.5;
        yield* person(ctx, out, px, S.y + 0.25, pd, { what: 'tea', k, yaw, pose: u2 < 0.75 ? 'stoop' : 'stand', top: INDIGO, robe: [0.12, 0.14, 0.3], sash: [0.72, 0.16, 0.14], hat: u3 < 0.5 ? 'cap' : 'kasa', hatC: u3 < 0.5 ? WHITE : STRAW, basket: C.teaLit, arms: 'fwd' });
      }
    }
  }
  for (const { i, wx0 } of cellsAround(ctx, 70, 10)) {
    const r = makeRng(hashInts(W.ws, 891, i));
    if (r() > 0.5) continue;
    const wx = wx0 + 70 * r();
    if (!inX(ctx, wx, 6) || wOf(W, wx, K.TERRACE) < 0.95) continue;
    const kr = Math.floor(r() * 9), q = W.trows[kr];
    if (!q) continue;
    const d = q.D + terrWave(W, wx) + 2 + 3 * r();
    if (!inD(d, dLo, dHi) || teaBump(W, wx, d).h > 0.3) continue;
    const f = terrField(W, kr, wx), y = W.H(wx, d);
    if (f.t === RP.WATER || f.t === RP.YOUNG) {
      const n = f.t === RP.WATER ? 1 + Math.floor(r() * 3) : 1;
      for (let j = 0; j < n; j++) yield* farmer(ctx, out, wx + j * 1.6 * figK(d), y, d + (r() - 0.5), { yaw: -1.57 + (r() - 0.5) * 0.6, bent: true, shirt: SHIRTS[Math.floor(r() * SHIRTS.length)], k: figK(d) * 1.1 });
      if (r() < 0.6) yield* egret(ctx, out, wx + 8 + 6 * r(), y, d + 2, { yaw: r() * 6.28, hunch: r() < 0.4, crane: false, heron: r() < 0.2 });
    } else if (r() < 0.6) yield* farmer(ctx, out, wx, y, d, { yaw: -1.57 + (r() - 0.5) * 1.2, bent: false, tool: true, shirt: SHIRTS[Math.floor(r() * SHIRTS.length)], k: figK(d) * 1.1 });
  }
}

// ---------------------------------------------------------------------------------------------
// The coast
// ---------------------------------------------------------------------------------------------
// The shore: rocks along the water's edge, wet and dark at the foot, and broken lines of foam where
// the swell runs in.
function* shoreline(ctx, out, W, dLo, dHi) {
  const st = 2.4;
  for (let x = st / 2; x < ctx.length; x += st) {
    const wx = ctx.x0 + x;
    if (wOf(W, wx, K.COAST) < 0.35) continue;
    const ds = shoreD(W, wx);
    const hb = harbourNear(W, wx), quay = hb && Math.abs(wx - hb.hx) < 170;
    for (let j = 0; j < 3; j++) {
      const fd = ds + 1.5 + j * (4 + 3 * j) + 2 * noise1(wx / 30 + j, W.ws + 901);
      if (!inD(fd, dLo, dHi) || W.H(wx, fd) > SEA) continue;
      const on = noise1(wx / (14 + 10 * j) + j * 7, W.ws + 902 + j) > 0.42 + 0.1 * j;
      if (!on || (quay && j > 0)) continue;
      const c = mix3(C.foam, C.seaMid, 0.15 * j);
      out(x, SEA + 0.05, -fd, st * 0.9, 0.06, 0.35 + 0.2 * j, c[0], c[1], c[2], 0.9 - 0.2 * j, 0, 0, 0, 1, KIND.GROUND);
    }
    if (quay) {
      // the quay's face: concrete standing out of the water
      if (inD(ds, dLo, dHi)) for (let k = 0; k < 2; k++) out(x, SEA + 0.4 + k * 0.6, -ds, st * 0.7, 0.35, 0.2, 0.52, 0.52, 0.5, 1, 0, 0, 0, 1, KIND.GROUND);
      continue;
    }
    // rocks: a lump every few metres, more where the shore is wild
    const r = makeRng(hashInts(W.ws, 903, Math.floor(wx / st)));
    if (r() < 0.55) {
      const rd = ds - 3 + 7 * r();
      if (inD(rd, dLo, dHi)) {
        const rr = 0.8 + 2.2 * r() * r();
        facetRock(out, x + (r() - 0.5) * st, Math.max(SEA - 0.3, W.H(wx, rd)) - 0.2, rd, rr * 1.3, rr * 0.8, rr, { rng: r, n: 150, color: mix3(C.shoreRock, C.wetRock, 0.5 * r()), kind: KIND.ROCK });
      }
    }
    if (out.due()) yield;
  }
}
// Rock islets and stacks out in the water, each with a few windswept pines on its top. Some at level
// 1 (topology) float clear of the sea.
const ICELL = 230;
function isletSite(W, i) {
  return site(W, 'isl', i, () => {
    const r = makeRng(hashInts(W.ws, 911, i));
    if (r() > 0.55) return null;
    const wx = (i + 0.2 + 0.6 * r()) * ICELL;
    if (wOf(W, wx, K.COAST) < 0.95) return null;
    const d = shoreD(W, wx) + 60 + 1800 * Math.pow(r(), 1.8);
    const hb = harbourNear(W, wx);
    if (hb && Math.abs(wx - hb.hx) < 200 && d < hb.db + 60) return null;
    const big = d > 400 ? 1.5 + 2 * r() : 1;
    return { i, wx, d, R: (5 + 12 * r()) * big, Hh: (5 + 18 * r()) * Math.sqrt(big), pines: 1 + Math.floor(r() * 5), seed: hashInts(W.ws, 912, i), lift: r() };
  });
}
function* islets(ctx, out, W, dLo, dHi, topo) {
  for (const { i } of cellsAround(ctx, ICELL, 60)) {
    const s = isletSite(W, i);
    if (!s || !inD(s.d, dLo - s.R, dHi + s.R) || !inX(ctx, s.wx, s.R + 10)) continue;
    yield* islet(ctx, out, s, topo, dLo, dHi);
  }
}
// One islet, as the pine islands of Matsushima: a steep hump of pale weathered tuff standing out of
// the sea, eaten back into a dark notch at the waterline, with a cap of green scrub and a few black
// pines on top. It was a stack of two to four facetRock blocks, each a squat solid 10 to 30 m across
// on 380 splats: from 100 m and more that is a handful of big flat facets a block, and with a ring of
// foam splats a third of the islet long at its foot it read as stacked slabs with streaks out to each
// side (the owner: "these.. islands? appear broken"). Now it is one surface of revolution (an ellipse
// in plan, Rx along the line and Rz across it) tiled with small flat splats lying in the surface, each
// facing its own way, over the half and a bit that the window sees during a pass; the splat size is
// about two pixels at its distance, coarser only if the islet would take more than its share; a dark
// core inside it keeps any seam closed. Its foot is a dark wet band and a line of short foam splats
// laid along the shore (never along the line, so the blur cannot draw them out). Lifted clear of the
// sea at the dreamlike level (topology), it shows a rough rocky underside instead of the foam.
function* islet(ctx, out, s, topo, dLo, dHi) {
  const r = makeRng(s.seed), x = s.wx - ctx.x0, d0 = s.d;
  // (every random number of the islet's shape first, a fixed count)
  const Rx = s.R, Rz = s.R * (0.62 + 0.3 * r()), H = s.Hh, lean = (r() - 0.5) * 0.25, salt = Math.floor(r() * 9973);
  const Hc = Math.min(H * 0.22, 0.2 * Rx + 0.5);                  // the rounded top
  const lift = topo > 0 && s.lift < 0.5 ? topo * (12 + 30 * s.lift) : 0;
  const yW = SEA + lift;
  const rockC = mix3([0.5, 0.47, 0.4], [0.42, 0.4, 0.36], r()), scrub = [0.15, 0.24, 0.1];
  const kind = lift > 0 ? KIND.SURREAL : KIND.ROCK;
  // (its outline in plan, and how it narrows up the face: a notch at the foot, steep sides, a
  // shoulder rounding into the top)
  const prof = (t) => (t < 0.1 ? 0.84 + 0.16 * smooth(0, 0.1, t) : 1 - 0.34 * Math.pow(smooth(0.3, 1, t), 1.4));
  // (and a lumpy outline: bays and buttresses round it, the same at every height but drifting)
  const lump = (ph, t) => 1 + 0.22 * (noise1(ph * 1.6 + t * 0.7, salt + 9) - 0.5) + 0.1 * (noise1(ph * 4.5, salt + 10) - 0.5);
  const dprof = (t) => (prof(Math.min(1, t + 0.02)) - prof(Math.max(0, t - 0.02))) / (Math.min(1, t + 0.02) - Math.max(0, t - 0.02));
  // splat size: about 2.2 px at this distance, coarser if the islet would take more than its share
  const dens = Math.min(1, out.density || 1);
  const pxA = (2.4 * Rx * 1158 / d0) * (H * 1158 / d0);
  const nMax = clamp(pxA / 6, 60, 2000) * dens;
  const area = Math.PI * (Rx + Rz) * 0.7 * H * 1.05 + Math.PI * Rx * Rz * 0.5;
  let sz = Math.max(0.1, 0.0019 * d0 / Math.sqrt(dens));
  if (area / sq(1.3 * sz) > nMax) sz = Math.sqrt(area / nMax) / 1.3;
  const g = 1.3 * sz;
  const z0 = -d0;
  const tone = (c, nx, ny, nz, ph, y) => {
    let k = 0.8 + 0.32 * noise2(ph * Rx / 3, y / 2.4, salt);           // weathered patches
    const f = noise1(ph * Rx / 1.1 + y * 0.05, salt + 1);              // fissures and streaks down the face
    k *= f < 0.22 ? 0.62 : 0.9 + 0.14 * f;
    return shade(mul3(c, k), nx, ny, nz, 0.5, 0.62);
  };
  // the core: dark, well inside, so nothing behind shows through a seam
  out(x, yW + H * 0.45, z0, Rx * 0.5, H * 0.36, Rz * 0.5, 0.12, 0.12, 0.1, 1, 0, 0, 0, 1, kind);
  // the faces: rows up the side, each a ring of splats over the side the window sees
  const rows = Math.max(2, Math.ceil(H / g));
  for (let iy = 0; iy < rows; iy++) {
    const t = (iy + 0.5) / rows, y = yW - 0.25 + t * (H + 0.25), p = prof(t), dp = dprof(t);
    const circ = Math.PI * (Rx + Rz) * p, nph = Math.max(6, Math.ceil(circ / g));
    for (let j = 0; j < nph; j++) {
      const ph = ((j + 0.5 * (iy & 1)) / nph) * Math.PI * 2, cp = Math.cos(ph), spn = Math.sin(ph);
      if (spn < -0.45) continue;                                      // the far side: never seen
      const lm = lump(ph, t), px = cp * Rx * p * lm + lean * t * Rx, pz = spn * Rz * p * lm;
      // normal: outward in plan, tipped up where the face narrows going up (down in the notch)
      let nx = cp * Rz, nz = spn * Rx, nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
      const ny = -dp * (Rx + Rz) * 0.5 / H;
      const l = Math.hypot(nx, ny, nz); const ux = nx / l, uy = ny / l, uz = nz / l;
      const yy = y - yW;
      let c = tone(rockC, ux, uy, uz, ph, yy);
      // scrub over the shoulder, hanging down the face in tongues
      const sc = smooth(0.6, 0.85, t + 0.3 * (noise1(ph * Rx / 4, salt + 2) - 0.5));
      if (sc > 0) c = mix3(c, shade(mul3(scrub, 0.85 + 0.3 * noise2(ph * 5, t * 6, salt + 4)), ux, Math.max(uy, 0.3), uz, 0.55, 0.5), sc);
      if (!lift && yy < 1.1) c = mix3(c, C.wetRock, smooth(1.1, 0.2, yy));           // wet and dark at the foot
      else if (t < 0.1) c = mul3(c, 0.7);                                              // the notch, in shadow
      const q = quatUpTo(ux, uy, uz);
      out(x + px, y, z0 + pz, sz, sz * 0.2, sz, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], kind);
    }
    if (out.due()) yield;
  }
  // the top: a low dome over the shoulder's outline, green scrub with rock breaking through
  const pT = prof(1), nr = Math.max(1, Math.ceil(Math.max(Rx, Rz) * pT / g));
  for (let k = 0; k < nr; k++) {
    const f = 1 - (k + 0.5) / nr, nph = Math.max(4, Math.ceil(Math.PI * (Rx + Rz) * pT * f / g));
    for (let j = 0; j < nph; j++) {
      const ph = ((j + 0.5 * (k & 1)) / nph) * Math.PI * 2, cp = Math.cos(ph), spn = Math.sin(ph);
      const lm = lump(ph, 1), px = (cp * Rx * pT * f * lm) + lean * Rx, pz = spn * Rz * pT * f * lm, y = yW + H + Hc * (1 - f * f);
      const nl = Math.hypot(cp * 2 * Hc * f / Math.max(1, Rx * pT), 1, spn * 2 * Hc * f / Math.max(1, Rz * pT));
      const ux = cp * 2 * Hc * f / Math.max(1, Rx * pT) / nl, uy = 1 / nl, uz = spn * 2 * Hc * f / Math.max(1, Rz * pT) / nl;
      const c = noise2(ph * 3, f * 4, salt + 3) > 0.7 ? tone(rockC, ux, uy, uz, ph, H) : shade(mul3(scrub, 0.85 + 0.3 * noise2(ph * 5, f * 6, salt + 4)), ux, uy, uz, 0.55, 0.5);
      const q = quatUpTo(ux, uy, uz);
      out(x + px, y, z0 + pz, sz, sz * 0.2, sz, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], kind);
    }
    if (out.due()) yield;
  }
  // scrub along the rim, round lumps that soften the skyline of the top
  const nLump = Math.min(80, Math.ceil(Math.PI * (Rx + Rz) * pT * 0.7 / Math.max(1, sz * 3)));
  for (let j = 0; j < nLump; j++) {
    const ph = Math.PI * (-0.15 + 1.3 * (j + 0.5) / nLump), cp = Math.cos(ph), spn = Math.sin(ph);
    const ls = Math.max(sz * 1.4, 0.35 + 0.05 * Rx), c = shade(mul3(scrub, 0.8 + 0.4 * h01(s.seed, j, 7)), cp * 0.3, 0.8, spn * 0.5, 0.55, 0.5);
    const lm = lump(ph, 1) * 0.94;
    out(x + cp * Rx * pT * lm + lean * Rx, yW + H + ls * 0.4, z0 + spn * Rz * pT * lm, ls * 1.2, ls * 0.75, ls, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.TREE);
  }
  if (lift > 0) {
    // lifted clear of the sea: the rough underside it was torn from, tapering to a point
    const urows = Math.max(2, Math.ceil(H * 0.7 / g));
    for (let iy = 0; iy < urows; iy++) {
      const t = (iy + 0.5) / urows, p = 0.84 * Math.pow(1 - t, 0.8), y = yW - 0.25 - t * H * 0.7;
      const nph = Math.max(5, Math.ceil(Math.PI * (Rx + Rz) * p / g));
      for (let j = 0; j < nph; j++) {
        const ph = ((j + 0.5 * (iy & 1)) / nph) * Math.PI * 2, cp = Math.cos(ph), spn = Math.sin(ph);
        if (spn < -0.45) continue;
        const l = Math.hypot(cp, -0.7, spn), c = shade(mul3(C.wetRock, 0.9 + 0.3 * noise2(ph * 3, t * 5, salt + 5)), cp / l, -0.7 / l, spn / l, 0.6, 0.5);
        const q = quatUpTo(cp / l, -0.7 / l, spn / l);
        out(x + cp * Rx * p, y, z0 + spn * Rz * p, sz, sz * 0.2, sz, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], KIND.SURREAL);
      }
      if (out.due()) yield;
    }
  } else {
    // foam where the swell breaks on its foot: short splats laid along the shore line
    const nf = Math.min(60, Math.ceil(Math.PI * (Rx + Rz) * 0.6 / Math.max(0.5, g)));
    for (let j = 0; j < nf; j++) {
      const ph = Math.PI * (-0.12 + 1.24 * (j + 0.5) / nf), cp = Math.cos(ph), spn = Math.sin(ph);
      if (noise1(ph * 3, salt + 6) < 0.35) continue;
      const lm = lump(ph, 0) * 0.86 * 1.06, fx = cp * Rx * lm, fz = spn * Rz * lm, q = quatYaw(Math.atan2(-cp * Rz, -spn * Rx));
      const len = Math.min(Math.max(0.3, g * 0.8), 0.18 * Math.PI * (Rx + Rz) / nf * 2);
      out(x + fx, SEA + 0.05, z0 + fz, len, 0.05, Math.max(0.12, sz * 0.5), C.foam[0], C.foam[1], C.foam[2], 0.85, q[0], q[1], q[2], q[3], KIND.GROUND);
    }
  }
  if (out.due()) yield;
  // its pines, leaning with the wind, on the top (each from its own world rng)
  const top = yW + H + Hc * 0.6;
  for (let k = 0; k < s.pines; k++) {
    const pr = makeRng(hashInts(s.seed, 77, k));
    const f = Math.sqrt(pr()) * 0.7, a = pr() * Math.PI * 2;
    const px = s.wx + Math.cos(a) * Rx * pT * f + lean * Rx, pd = d0 - Math.sin(a) * Rz * pT * f, u = pr(), u2 = pr();
    if (!inD(pd, dLo, dHi)) continue;
    const g2 = placedGroup(true, px, pd), P = 1158 * 8 / pd;
    if (P > 30) yield* pine(ctx, groveOut(out, g2), px - ctx.x0, pd, top - 0.3, pr);
    else yield* crownOf(out, px - ctx.x0, top - 0.5, pd, 8 + 4 * u, 7, P, P < 7 ? 1 : 3, SP.PINE, [0.15, 0.23, 0.12], [0.06, 0.11, 0.07], grove(g2), false, u2);
  }
}
// The black pines along the coast's bank between the line and the shore, leaning seaward.
function* coastPines(ctx, out, W, dLo, dHi) {
  for (const { i, wx0 } of cellsAround(ctx, 10, 10)) {
    const r = makeRng(hashInts(W.ws, 921, i));
    if (r() > 0.7) continue;
    const wx = wx0 + 10 * r();
    if (wOf(W, wx, K.COAST) < 0.7) continue;
    const ds = shoreD(W, wx), hb = harbourNear(W, wx);
    if (hb && Math.abs(wx - hb.hx) < 200) continue;
    const d = 14 + Math.max(4, ds - 19) * r();
    if (!inD(d, dLo, dHi) || !inX(ctx, wx, 8)) continue;
    yield* pine(ctx, groveOut(out, placedGroup(true, wx, d)), wx - ctx.x0, d, W.H(wx, d), r);
  }
}
// The coast's foreground, between the line and the rocks: the bank was a plain lawn. Now susuki
// (pampas grass) stands on it in drifts, arching blades under silver plumes that sway with the
// music (kit MOVE.SWAY); and here and there along the top of the shore, the fishermen's things:
// nets hung to dry on a pole rack, their floats along the top (the nets flutter, MOVE.FLAG), or a
// boat hauled out and turned over on trestles, its red bottom to the sky.
const SUSUKI = [0.76, 0.72, 0.6];
function* coastGrass(ctx, out, W, dLo, dHi) {
  for (const { i, wx0 } of cellsAround(ctx, 5, 3)) {
    const r = makeRng(hashInts(W.ws, 931, i));
    const wx = wx0 + 5 * r(), u = r();
    if (u > 0.3 + 0.6 * smooth(0.4, 0.62, noise1(wx / 60, W.ws + 932))) continue;
    if (wOf(W, wx, K.COAST) < 0.7 || !inX(ctx, wx, 2)) continue;
    const ds = shoreD(W, wx), hb = harbourNear(W, wx);
    if (hb && Math.abs(wx - hb.hx) < 200) continue;
    const d = 10 + Math.max(2, ds - 17) * r();
    if (!inD(d, dLo, dHi)) continue;
    const y = W.H(wx, d), x = wx - ctx.x0, H = 1.3 + 1.1 * r(), nb = 7 + Math.floor(r() * 5), tr = Math.max(0.05, 0.0009 * d);
    for (let k = 0; k < nb; k++) {
      const a = (k / nb - 0.5) * 1.5 + (r() - 0.5) * 0.3, h = H * (0.6 + 0.4 * r()), c = jitter(mix3([0.3, 0.42, 0.16], [0.52, 0.5, 0.26], r()), r, 0.1);
      const bx = x + (r() - 0.5) * 0.5, tx = bx + Math.sin(a) * h * 0.55, dz = (r() - 0.5) * 0.6;
      swayStrut(out, bx, y - 0.05, -d - dz, tx, y + h * 0.9, -d - dz, tr, c, 2, y, KIND.HEDGE);
      if (k % 2 === 0) swayBlob(out, tx + Math.sin(a) * 0.14, y + h * 0.9 + 0.26, -d - dz, 0.11 + tr, 0.36, jitter(SUSUKI, r, 0.06), y, KIND.HEDGE);
    }
    if (out.due()) yield;
  }
  for (const { i, wx0 } of cellsAround(ctx, 45, 8)) {
    const r = makeRng(hashInts(W.ws, 933, i));
    const u = r(), wx = wx0 + 10 + 25 * r();
    if (u > 0.7 || wOf(W, wx, K.COAST) < 0.9) continue;
    const ds = shoreD(W, wx), hb = harbourNear(W, wx);
    if ((hb && Math.abs(wx - hb.hx) < 210) || ds < 38) continue;
    const d = ds - 11 - 4 * r();
    if (!inD(d, dLo, dHi) || !inX(ctx, wx, 7)) continue;
    const y = W.H(wx, d), x = wx - ctx.x0, tr = Math.max(0.06, 0.0009 * d), ST = MOVE.STILL;
    if (u < 0.36) {
      // a rack of poles with nets hung over it to dry
      const hw = 3.2 + 1.6 * r(), top = y + 2.1;
      for (const px of [-hw, 0, hw]) strutM(out, x + px, y - 0.1, -d, x + px, top, -d, tr * 1.2, WOODC, 3, KIND.OTHER, ST);
      strutM(out, x - hw - 0.3, top, -d, x + hw + 0.3, top, -d, tr, WOODC, 6, KIND.OTHER, ST);
      const nc = Math.round(hw * 2 / 0.9);
      for (let k = 0; k < nc; k++) {
        const px = x - hw + (k + 0.5) * (2 * hw / nc), nt = k % 3 === 1 ? [0.2, 0.36, 0.3] : [0.13, 0.28, 0.33], drop = 1.1 + 0.6 * noise1(k * 0.9, i);
        for (let j = 0; j < 2; j++) out(px, top - 0.1 - drop * (0.25 + 0.5 * j), -d + 0.04, 0.42, drop * 0.3, 0.03, nt[0], nt[1], nt[2], 0.82, 0, 0, 0, 1, KIND.OTHER, MOVE.FLAG);
        const fc = k % 2 ? [0.8, 0.38, 0.08] : [0.78, 0.76, 0.7];
        out(px, top + 0.06, -d + 0.06, 0.14, 0.14, 0.14, fc[0], fc[1], fc[2], 1, 0, 0, 0, 1, KIND.OTHER, ST);
      }
    } else {
      // a boat hauled out and turned over on trestles
      const L = 2.3 + 0.6 * r(), lean = (r() - 0.5) * 0.3, paint = r() < 0.5 ? [0.5, 0.15, 0.11] : [0.14, 0.26, 0.42];
      out(x, y + 0.05, -d, L * 1.05, 0.03, 0.9, 0.06, 0.09, 0.05, 0.5, 0, 0, 0, 1, KIND.GROUND, ST);
      for (const px of [-L * 0.55, L * 0.55]) strutM(out, x + px, y, -d + 0.5, x + px, y + 0.45, -d + 0.5, tr * 1.3, WOODC, 1, KIND.OTHER, ST);
      for (let k = 0; k < 8; k++) {
        const t = (k + 0.5) / 8 * 2 - 1, px = x + t * L, hh = 0.62 * (1 - 0.65 * Math.pow(Math.abs(t), 2.2)), bw = 0.62 * (1 - 0.6 * t * t), by = y + 0.45 + lean * t;
        out(px, by + hh * 0.3, -d, L / 8 * 1.15, hh * 0.3, bw, 0.76, 0.75, 0.71, 1, 0, 0, 0, 1, KIND.OTHER, ST);
        out(px, by + hh * 0.78, -d, L / 8 * 1.15, hh * 0.24, bw * 0.75, paint[0], paint[1], paint[2], 1, 0, 0, 0, 1, KIND.OTHER, ST);
      }
      strutM(out, x - L * 0.85, y + 1.02 - lean * 0.85, -d, x + L * 0.85, y + 1.02 + lean * 0.85, -d, tr, mul3(paint, 0.6), 4, KIND.OTHER, ST);
    }
    if (out.due()) yield;
  }
}
// A torii standing in the sea, a little way out: one in most coast sections.
function seaToriiOf(W, s) {
  return site(W, 'stor', s, () => {
    if (kindOf(W, s) !== K.COAST) return null;
    const r = makeRng(hashInts(W.ws, 931, s));
    if (r() > 0.9) return null;
    // (well clear of the harbour: on the far side of the section from it)
    const a = bnd(W, s), b = bnd(W, s + 1), hb = harbourOf(W, s);
    let wx = a + (b - a) * (0.15 + 0.7 * r());
    if (hb && Math.abs(wx - hb.hx) < 350) wx = hb.hx - a > b - hb.hx ? a + (hb.hx - a) * 0.4 : b - (b - hb.hx) * 0.4;
    if ((hb && Math.abs(wx - hb.hx) < 350) || wOf(W, wx, K.COAST) < 0.999) return null;
    return { wx, d: shoreD(W, wx) + 30 + 60 * r(), H: 11 + 3 * r(), seed: hashInts(W.ws, 932, s) };
  });
}
function* seaTorii(ctx, out, W, dLo, dHi, topo) {
  const s0 = Math.floor(ctx.x0 / SECL);
  for (let s = s0 - 1; s <= s0 + 2; s++) {
    const t = seaToriiOf(W, s);
    if (!t || !inD(t.d, dLo, dHi) || !inX(ctx, t.wx, 12)) continue;
    const y0 = SEA - 0.4 + (topo > 0 ? topo * 18 : 0);
    yield* torii(ctx, groveOut(out, 1 + 2 * (s & 1)), t.wx - ctx.x0, y0, t.d, t.H, KIND.BUILDING, Math.max(0.25, 0.0012 * t.d));
    // its reflection: the pillars' colour broken in the water below them
    for (const sg of [-1, 1]) for (let k = 0; k < 6; k++) out(t.wx - ctx.x0 + sg * t.H * 0.33 + (h01(t.seed, k, sg + 2) - 0.5) * 0.6, SEA + 0.03, -(t.d - 1 - k * 1.4), t.H * 0.05, 0.03, 0.6, 0.6, 0.22, 0.14, 0.7 - 0.08 * k, 0, 0, 0, 1, KIND.GROUND);
  }
}
// A fishing boat: a white or blue hull, a wheelhouse, a mast with a lamp; rigid (MOVE.STILL).
// It was drawn as three long strips (hull side, keel, deck) and a wheelhouse of three splats each as
// big as its face: by the quay the hull read as a white slab and the wheelhouse as a pale glow over
// it. Now every face is tiled with small splats, short along the line so the blur cannot draw them
// into streaks: the hull side rising to a raked bow, a red-brown band at the waterline and a dark
// rubbing strake along the deck line, the deck, a wheelhouse aft with its band of dark windows and a
// roof, a mast with a yard. Pieces coarsen with distance (detail()), never more than 32 along a hull.
function* boat(ctx, out, x, d, o) {
  const so = moveOut(out, MOVE.STILL), k = o.k || 1.5, L = o.L * k, B = L * 0.3, r = o.rng, z = -d;
  const hull = o.hull || (r() < 0.5 ? [0.74, 0.74, 0.72] : [0.2, 0.32, 0.56]), dir = o.dir || 1;
  const y0 = SEA + 0.05, s = Math.max(0.12, detail(out, d, 0.9), L / 32);
  const n = Math.max(4, Math.round(L / (s * 1.3))), st = L / n;
  const hh = 0.95 * k;                                                        // freeboard amidships
  const strake = [0.17, 0.16, 0.16], anti = [0.42, 0.14, 0.1], deck = [0.46, 0.44, 0.4];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, w = B * 0.5 * (t > 0.68 ? Math.sqrt(Math.max(0.04, (1 - t) / 0.32)) : 1 - 0.12 * smooth(0.12, 0, t));
    const px = x + dir * (t - 0.5) * L, top = y0 + hh + 0.4 * k * Math.pow(smooth(0.55, 1, t), 1.5);
    const bot = y0 - 0.1 + 0.25 * k * smooth(0.8, 1, t);                     // the forefoot lifts at the bow
    // the hull side the window sees, in rows, with its bands
    const nr = clamp(Math.round((top - bot) / (s * 1.1)), 2, 5), rh = (top - bot) / nr;
    for (let j = 0; j < nr; j++) {
      const yy = bot + (j + 0.5) * rh, f = (yy - y0) / hh;
      // (the bands only where there are rows enough for them: far off a hull is its own colour)
      const c = nr < 4 ? faceTone(hull, 0, 1) : f < 0.2 ? anti : yy > top - Math.max(rh, 0.16 * k) ? strake : faceTone(hull, 0, 1);
      so(px, yy, z + w * 0.95, st * 0.75, rh * 0.62, 0.05, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER);
    }
    // the deck, and the far gunwale that shows over it
    so(px, top - 0.08 * k, z, st * 0.75, 0.05, w * 0.8, deck[0], deck[1], deck[2], 1, 0, 0, 0, 1, KIND.OTHER);
    so(px, top + 0.05 * k, z - w * 0.9, st * 0.75, 0.1 * k, 0.05, strake[0], strake[1], strake[2], 1, 0, 0, 0, 1, KIND.OTHER);
    // a darker shadow on the water along the hull's side
    so(px, SEA + 0.03, z + w * 1.15, st * 0.75, 0.03, 0.25 * k, 0.07, 0.13, 0.15, 0.7, 0, 0, 0, 1, KIND.OTHER);
  }
  // the wheelhouse, aft: a white box with a band of dark windows and a grey roof
  const cx = x - dir * L * 0.2, cw = L * 0.13, cd = B * 0.32, cy0 = y0 + hh, ch = 1.55 * k;
  const ts = Math.max(s, cw / 5), nu = Math.max(2, Math.round(2 * cw / (ts * 1.2))), nv = Math.max(2, Math.round(ch / (ts * 1.2)));
  for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) {
    const u = -cw + (a + 0.5) * 2 * cw / nu, v = cy0 + (b + 0.5) * ch / nv, fv = (b + 0.5) / nv;
    const c = fv > 0.55 && fv < 0.85 && Math.abs(u) < cw * 0.85 ? [0.1, 0.12, 0.15] : faceTone(WHITE, 0, 1);
    so(cx + u, v, z + cd, cw / nu * 1.25, ch / nv * 0.62, 0.05, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER);
  }
  // its two ends, lit and shaded, each a column of pieces
  for (const sg of [-1, 1]) {
    const c = faceTone(WHITE, sg, 0);
    for (let b = 0; b < nv; b++) so(cx + sg * cw, cy0 + (b + 0.5) * ch / nv, z, 0.05, ch / nv * 0.62, cd * 0.9, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER);
  }
  so(cx, cy0 + ch + 0.06 * k, z, cw * 1.12, 0.07 * k, cd * 1.15, 0.3, 0.3, 0.32, 1, 0, 0, 0, 1, KIND.OTHER);
  // the mast forward of it, with a yard across near the top
  const mr = Math.max(0.06, 0.0007 * d), mx = x + dir * L * 0.1;
  strutM(so, mx, cy0 - 0.1, z, mx, y0 + 4.6 * k, z, mr, [0.55, 0.55, 0.53], 3, KIND.OTHER, MOVE.STILL);
  strutM(so, mx - 0.7 * k, y0 + 3.9 * k, z, mx + 0.7 * k, y0 + 3.9 * k, z, mr * 0.8, [0.45, 0.45, 0.44], 2, KIND.OTHER, MOVE.STILL);
  if (o.flag) out(mx - dir * 0.5 * k, y0 + 4.3 * k, z, 0.5 * k, 0.3 * k, 0.03, o.flag[0], o.flag[1], o.flag[2], 1, 0, 0, 0, 1, KIND.OTHER, MOVE.FLAG);
  if (o.night) out(mx, y0 + 4.7 * k, z, 0.15 * k, 0.15 * k, 0.15 * k, 1, 0.97, 0.85, 1, 0, 0, 0, 1, KIND.LIGHT);
  if (out.due()) yield;
}
const FLAGS = [[0.78, 0.14, 0.1], [0.12, 0.3, 0.7], [0.8, 0.7, 0.12], [0.78, 0.78, 0.76]];
// The harbour: a breakwater of concrete armoured with tetrapods, a little lighthouse at its end, boats
// moored inside, sheds and drying nets on the quay, people at work and fishing off the wall.
function* harbour(ctx, out, W, dLo, dHi) {
  const night = isNight(ctx);
  const s0 = Math.floor(ctx.x0 / SECL);
  for (let s = s0 - 1; s <= s0 + 2; s++) {
    const h = harbourOf(W, s);
    if (!h || !inX(ctx, h.hx, h.len + 60)) continue;
    const r = makeRng(h.seed), so = moveOut(out, MOVE.STILL);
    const bx0 = h.hx - h.len * 0.55, bx1 = h.hx + h.len * 0.45;
    // the breakwater: its face to the harbour, its top, and the tetrapods heaped on its sea side
    if (inD(h.db, dLo - 6, dHi + 6)) {
      const st = Math.max(0.8, detail(out, h.db, 1.8));
      for (let wx = Math.max(bx0, ctx.x0); wx < Math.min(bx1, ctx.x0 + ctx.length); wx += st) {
        const x = wx - ctx.x0;
        for (let k = 0; k < 3; k++) so(x, SEA + 0.5 + k * 0.9, -(h.db - 3), st * 0.7, 0.5, 0.2, 0.56 - 0.05 * k, 0.56 - 0.05 * k, 0.53 - 0.05 * k, 1, 0, 0, 0, 1, KIND.OTHER);
        so(x, SEA + 3.1, -h.db, st * 0.7, 0.12, 2.9, 0.66, 0.66, 0.63, 1, 0, 0, 0, 1, KIND.OTHER);
        const tr = makeRng(hashInts(h.seed, Math.floor(wx / st)));
        for (let k = 0; k < 2; k++) { const c = mul3([0.6, 0.6, 0.57], 0.75 + 0.3 * tr()); so(x + (tr() - 0.5) * st, SEA + 3 + 1.2 * tr(), -(h.db + 3.5 + 3 * tr()), 1.3, 1.0, 1.2, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER); }
      }
      // the short arm back to the shore at the near end
      for (let d = h.qd; d < h.db; d += st) if (inD(d, dLo, dHi) && inX(ctx, bx0, 0)) {
        so(bx0 - ctx.x0 + 1.5, SEA + 2, -d, 0.15, 1.5, st * 0.7, 0.62, 0.62, 0.6, 1, 0, 0, 0, 1, KIND.OTHER);
        so(bx0 - ctx.x0, SEA + 3.1, -d, 2.8, 0.12, st * 0.7, 0.66, 0.66, 0.63, 1, 0, 0, 0, 1, KIND.OTHER);
      }
      // the lighthouse at the open end: a white tower with a red band (or all red), its lamp
      const lx = bx1 - 3 - ctx.x0, red = r() < 0.4;
      if (inX(ctx, bx1, 4)) {
        const ly = SEA + 3.2, lr = 1.3;
        for (let k = 0; k < 9; k++) {
          const c = red || k === 6 ? [0.74, 0.14, 0.1] : [0.78, 0.78, 0.76];
          for (const [u, v, tn] of [[0, 1, 1], [-0.7, 0.7, 1.05], [0.7, 0.7, 0.8]]) so(lx + u * lr * (1 - k * 0.03), ly + 0.45 + k * 0.9, -(h.db - v * lr * (1 - k * 0.03)), lr * 0.62, 0.55, 0.06, c[0] * tn, c[1] * tn, c[2] * tn, 1, 0, 0, 0, 1, KIND.OTHER);
        }
        so(lx, ly + 8.7, -h.db, lr * 1.1, 0.15, lr * 1.1, 0.2, 0.2, 0.22, 1, 0, 0, 0, 1, KIND.OTHER);
        if (night) { out(lx, ly + 9.3, -h.db, 0.6, 0.5, 0.6, 1, 0.9, 0.6, 1, 0, 0, 0, 1, KIND.LIGHT); out(lx, ly + 9.3, -h.db + 0.4, 3, 3, 1, 1, 0.9, 0.6, 0.18, 0, 0, 0, 1, KIND.LIGHT); }
        else so(lx, ly + 9.3, -h.db, 0.6, 0.5, 0.6, 0.5, 0.6, 0.62, 1, 0, 0, 0, 1, KIND.OTHER);
        so(lx, ly + 10.2, -h.db, lr * 0.7, 0.35, lr * 0.7, 0.74, 0.16, 0.1, 1, 0, 0, 0, 1, KIND.OTHER);
      }
      // two anglers on the wall
      for (let k = 0; k < 2; k++) { const px = h.hx + (r() - 0.3) * h.len * 0.6; yield* person(ctx, out, px, SEA + 3.2, h.db - 1, { what: 'angler', k: figK(h.db), yaw: -1.57, top: SHIRTS[k + 2], hat: 'cap', hatC: [0.3, 0.4, 0.3], tool: 'rod' }); }
    }
    // boats moored inside, in a row along the quay and a few further out
    const nb = 5 + Math.floor(r() * 5);
    for (let k = 0; k < nb; k++) {
      const bxw = bx0 + 12 + (h.len - 24) * (k + 0.5) / nb + (r() - 0.5) * 6, bd = k % 3 === 2 ? h.qd + 25 + (h.db - h.qd - 40) * r() : h.qd + 6 + 2 * r();
      if (!inD(bd, dLo, dHi) || !inX(ctx, bxw, 12)) { r(); r(); continue; }
      yield* boat(ctx, out, bxw - ctx.x0, bd, { L: 7 + 5 * r(), rng: r, dir: r() < 0.5 ? 1 : -1, k: 1.4, flag: r() < 0.5 ? FLAGS[k % 4] : null, night });
    }
    // on the quay apron: stacks of fish crates, a kei truck, rigid (MOVE.STILL)
    for (let k = 0; k < 8; k++) {
      const cr = makeRng(hashInts(h.seed, 40, k)), wx = h.hx + (cr() - 0.5) * 300, d = 13 + 14 * cr();
      if (!inD(d, dLo, dHi) || !inX(ctx, wx, 6) || Math.abs(wx - h.hx) > 190) continue;
      const y = W.H(wx, d), x = wx - ctx.x0;
      if (k === 0) { yield* keiTruck(ctx, tagOut(out, MOVE.STILL), wx, y, d, { k: 1.3, yaw: cr() < 0.5 ? 0 : Math.PI, seed: hashInts(h.seed, 41), body: WHITE, load: [0.2, 0.4, 0.7], night }); continue; }
      const cc = [[0.16, 0.36, 0.7], [0.78, 0.4, 0.1], [0.7, 0.7, 0.68]][k % 3], nx = 1 + Math.floor(cr() * 3), ny = 1 + Math.floor(cr() * 4);
      for (let a2 = 0; a2 < nx; a2++) for (let b2 = 0; b2 < ny; b2++) { const t = faceTone(cc, 0, 1); so(x + a2 * 1.0, y + 0.2 + b2 * 0.42, -d, 0.48, 0.2, 0.36, t[0], t[1], t[2], 1, 0, 0, 0, 1, KIND.OTHER); }
    }
    // on the quay: sheds, nets drying on poles (MOVE.FLAG), crates, people mending nets
    for (let k = 0; k < 4; k++) {
      const wx = h.hx + (k - 1.5) * 45 + (r() - 0.5) * 10, d = LANE_D + 9 + 3 * r();
      if (!inD(d, dLo, dHi) || !inX(ctx, wx, 10)) { r(); r(); continue; }
      yield* jhouse(ctx, groveOut(out, 2 * (k & 1)), wx - ctx.x0, d, { w: 8 + 3 * r(), dep: 6, storeys: 1, yaw: 0, style: 3, hip: false, y: W.H(wx, d), s: Math.max(0.25, detail(out, d, 1.8)), rng: r, lit: litShare(ctx), seed: hashInts(h.seed, k), roofCol: [0.3, 0.38, 0.46] });
    }
    for (let k = 0; k < 3; k++) {
      const wx = h.hx + (k - 1) * 55 + 18, d = h.qd - 5;
      if (!inD(d, dLo, dHi) || !inX(ctx, wx, 8)) continue;
      const x = wx - ctx.x0, y = W.H(wx, d), nc = [[0.2, 0.45, 0.32], [0.2, 0.3, 0.6], [0.6, 0.5, 0.2]][k];
      for (const u of [-3, 3]) strutM(so, x + u, y, -d, x + u, y + 2.6, -d, 0.06, WOODC, 2, KIND.OTHER, MOVE.STILL);
      for (let u = -2.7; u <= 2.7; u += 0.9) for (let v = 0; v < 3; v++) out(x + u, y + 2.2 - v * 0.55, -d, 0.5, 0.32, 0.04, nc[0], nc[1], nc[2], 0.85, 0, 0, 0, 1, KIND.OTHER, MOVE.FLAG);
      yield* person(ctx, out, wx + 1, y, d - 2.2, { what: 'fisher', k: figK(d), yaw: 1.57, pose: 'crouch', top: [0.2, 0.3, 0.42], hat: 'cap', hatC: WHITE });
    }
  }
}
// Boats out on the water, beyond the shore.
function* seaBoats(ctx, out, W, dLo, dHi) {
  for (const { i, wx0 } of cellsAround(ctx, 300, 40)) {
    const r = makeRng(hashInts(W.ws, 941, i));
    if (r() > 0.5) continue;
    const wx = wx0 + 300 * r();
    if (wOf(W, wx, K.COAST) < 0.95) continue;
    const d = shoreD(W, wx) + 90 + 1600 * Math.pow(r(), 1.5);
    if (!inD(d, dLo, dHi) || !inX(ctx, wx, 20)) continue;
    yield* boat(ctx, out, wx - ctx.x0, d, { L: 9 + 8 * r(), rng: r, dir: r() < 0.5 ? 1 : -1, k: 1.6 + d / 500, flag: FLAGS[i & 3], night: isNight(ctx) });
  }
}

// ---------------------------------------------------------------------------------------------
// The town
// ---------------------------------------------------------------------------------------------
// The town is laid in blocks along the line, each 60-110 m long with a cross street of 7 m at its
// start; the front row of houses and shops faces the street that runs along the line (LANE_D), the
// rows behind are seen over the lower roofs and down the cross streets.
const TBC = 85;
const SIGNS = [[0.78, 0.12, 0.1], [0.12, 0.3, 0.7], [0.8, 0.66, 0.1], [0.14, 0.5, 0.26], [0.78, 0.78, 0.76], [0.7, 0.3, 0.5]];
function townBlock(W, i) {
  return site(W, 'tb', i, () => {
    const x0 = i * TBC;
    if (wOf(W, x0, K.TOWN) < 0.5 || wOf(W, x0 + TBC, K.TOWN) < 0.5) return null;
    const r = makeRng(hashInts(W.ws, 951, i));
    const houses = [], trees = [];
    const tp = templeNear(W, x0 + TBC / 2);
    for (let row = 0, d = LANE_D + 4.8; d < TOWN_D - 20; row++) {
      const dep = 7 + 2 * r(), dc = d + dep / 2;
      let x = x0 + 8;
      while (x < x0 + TBC - 4) {
        const w = 7 + 4 * r(), wx = x + w / 2;
        x += w + 0.6 + 1.8 * r();
        if (x > x0 + TBC) break;
        if (tp && Math.abs(wx - tp.wx) < 34 && Math.abs(dc - tp.d) < 30) continue;
        const u = r();
        // (beyond the third row the town thins out to houses among gardens)
        if (row > 2 && u < 0.35) continue;
        if (u < (row === 0 ? 0.12 : 0.08)) { trees.push({ wx, d: dc, seed: hashInts(W.ws, 953, i, Math.round(wx * 4), Math.round(dc)) }); continue; }
        if (row === 0 && u < 0.18) { houses.push({ wx, d: dc, vend: true, seed: hashInts(W.ws, 954, i, Math.round(wx)) }); continue; }
        houses.push({ wx, d: dc, w, dep, row, storeys: r() < (row === 0 ? 0.65 : 0.75) ? 2 : 1, style: Math.floor(r() * 4), hip: r() < 0.5, shop: row === 0 && r() < 0.5, sign: SIGNS[Math.floor(r() * SIGNS.length)], seed: hashInts(W.ws, 952, i, Math.round(wx * 4), row) });
      }
      d += dep + (row % 2 ? 4.5 : 1.5) + 2 * r();
    }
    return { i, x0, houses, trees, front: houses.filter((h) => h.row === 0 && !h.vend) };
  });
}
// The height of a town house's ridge above its ground (as jhouse() builds it).
function ridgeOf(h) { return (h.storeys || 1) * 2.8 + 0.2 + h.dep * (h.hip ? 0.3 : 0.34); }
// Can a house behind the front row be seen from the line? Along the ray square to the line and
// rays 36 degrees either side (the window sees it from all of them as the train passes), is there a
// gap in the front row, or a front house whose ridge stands lower in the window than this one's?
function seenBehind(W, h, y) {
  const aB = (y + ridgeOf(h) - CAMY) / (h.d - h.dep / 2);
  for (const u of [-0.72, 0, 0.72]) {
    const dF = LANE_D + 8, xr = h.wx - u * (h.d - dF), b = townBlock(W, Math.floor(xr / TBC));
    if (!b) return true;
    let blocked = false;
    for (const f of b.front) {
      if (Math.abs(xr - f.wx) > f.w / 2 + 0.3) continue;
      const aF = (W.H(f.wx, f.d) + ridgeOf(f) - CAMY) / (f.d - f.dep / 2);
      if (aF > aB) blocked = true;
      break;
    }
    if (!blocked) return true;
  }
  return false;
}
// The temple: one in most town sections, with its five-storey pagoda over the roofs.
function templeOf(W, s) {
  return site(W, 'tmp', s, () => {
    if (kindOf(W, s) !== K.TOWN) return null;
    const r = makeRng(hashInts(W.ws, 961, s));
    if (r() > 0.8) return null;
    const a = bnd(W, s), b = bnd(W, s + 1);
    return { wx: a + (b - a) * (0.25 + 0.5 * r()), d: 110 + 60 * r(), H: 30 + 6 * r(), seed: hashInts(W.ws, 962, s) };
  });
}
function templeNear(W, wx) { const s0 = Math.floor(wx / SECL); for (let s = s0 - 1; s <= s0 + 1; s++) { const t = templeOf(W, s); if (t && Math.abs(t.wx - wx) < 120) return t; } return null; }
function* town(ctx, out, W, dLo, dHi, opts = {}) {
  const lit = litShare(ctx), night = isNight(ctx);
  const hidden = skyline(ctx, W, 20, Math.max(dHi, 60));
  yield* temple(ctx, out, W, dLo, dHi, opts);
  for (const { i } of cellsAround(ctx, TBC, 20)) {
    const b = townBlock(W, i);
    if (!b) continue;
    for (const h of b.houses) {
      if (!inD(h.d, dLo - 6, dHi + 6) || !inX(ctx, h.wx, 8)) continue;
      const y = W.H(h.wx, h.d), x = h.wx - ctx.x0;
      if (h.vend) { yield* vending(ctx, out, x, y, h.d - 2, h.seed); continue; }
      // (a house behind the front row: only where it can be seen, over a lower roof or down a street)
      if (h.row > 0 && (hidden(x, h.d, y + ridgeOf(h)) || !seenBehind(W, h, y))) continue;
      const g = placedGroup(false, h.wx, h.d) ^ 1;
      const s = Math.max(h.row === 0 ? 0.3 : 0.45, detail(out, h.d, h.row === 0 ? 2.2 : 2.8));
      yield* jhouse(ctx, groveOut(out, g), x, h.d, { w: h.w, dep: h.dep, storeys: h.storeys, yaw: 0, style: h.style, hip: h.hip, y, s, rng: makeRng(h.seed), lit: h.row === 0 ? lit * 1.4 : lit, seed: h.seed });
      if (h.shop) yield* shopFront(ctx, out, W, h, x, y, night);
    }
    for (const t of b.trees) {
      if (!inD(t.d, dLo, dHi) || !inX(ctx, t.wx, 8)) continue;
      const r = makeRng(t.seed), se = seasonAt(W, t.wx), go = groveOut(out, placedGroup(false, t.wx, t.d)), y = W.H(t.wx, t.d);
      if (se === 2 && r() < 0.6) yield* maple(ctx, go, t.wx - ctx.x0, t.d, y, r, se);
      else if (r() < 0.7) yield* cherry(ctx, go, t.wx - ctx.x0, t.d, y, r, 1.1, se);
      else yield* pine(ctx, groveOut(out, placedGroup(true, t.wx, t.d)), t.wx - ctx.x0, t.d, y, r);
    }
  }
}
function* temple(ctx, out, W, dLo, dHi, opts) {
  const s0 = Math.floor(ctx.x0 / SECL);
  for (let s = s0 - 1; s <= s0 + 1; s++) {
    const t = templeOf(W, s);
    if (!t) continue;
    const r = makeRng(t.seed);
    if (inD(t.d, dLo, dHi) && inX(ctx, t.wx, 20)) {
      const y = W.H(t.wx, t.d), sr = Math.max(0.25, detail(out, t.d, 1.4));
      const tall = (opts.scale || 0) > 0;
      yield* pagoda5(ctx, groveOut(out, 2 * (s & 1)), t.wx - ctx.x0, t.d, y - 0.3, tall ? { H: 320 * opts.scale + 40, tiers: 50, s: Math.max(sr, 1.2), kind: KIND.SURREAL, rng: r } : { H: t.H, tiers: 5, s: sr, rng: r });
    }
    const hx = t.wx + 26, hd = t.d + 4;
    if (inD(hd, dLo, dHi) && inX(ctx, hx, 14)) yield* jhouse(ctx, groveOut(out, 1 + 2 * (s & 1)), hx - ctx.x0, hd, { w: 17, dep: 13, storeys: 1, yaw: 0, style: 1, hip: true, y: W.H(hx, hd), s: Math.max(0.3, detail(out, hd, 1.8)), rng: makeRng(hashInts(t.seed, 2)), windows: false, seed: t.seed });
    for (let k = 0; k < 5; k++) {
      const pr = makeRng(hashInts(t.seed, 3, k)), px = t.wx - 20 + 50 * pr(), pd = t.d - 16 + 10 * pr();
      if (!inD(pd, dLo, dHi) || !inX(ctx, px, 8) || Math.abs(px - t.wx) < 7) continue;
      const se = seasonAt(W, px);
      if (se === 0 && k < 3) yield* cherry(ctx, groveOut(out, placedGroup(false, px, pd)), px - ctx.x0, pd, W.H(px, pd), pr, 1.2, 0);
      else yield* pine(ctx, groveOut(out, placedGroup(true, px, pd)), px - ctx.x0, pd, W.H(px, pd), pr);
    }
  }
}
// A shop's front: a sign board over the door, a noren curtain in the doorway (MOVE.FLAG), a red paper
// lantern by it; lit by night (the sign and the lantern are lights).
function* shopFront(ctx, out, W, h, x, y, night) {
  const z = -(h.d - h.dep / 2 - 0.15), r = makeRng(hashInts(h.seed, 71)), c = h.sign;
  const sw = Math.min(h.w * 0.8, 6), sy = y + 3.4;
  const glow = night && r() < 0.85;
  for (let u = -sw / 2 + 0.3; u < sw / 2; u += 0.6) out(x + u, sy, z, 0.36, 0.32, 0.05, glow ? Math.max(c[0], 0.3) * 1.25 : c[0], glow ? Math.max(c[1], 0.3) * 1.25 : c[1], glow ? 1 : c[2], 1, 0, 0, 0, 1, glow ? KIND.LIGHT : KIND.BUILDING);
  // white characters on it
  for (let k = 0; k < 3; k++) out(x - sw / 4 + k * sw / 4, sy, z + 0.03, 0.2, 0.16, 0.03, glow ? 1 : 0.78, glow ? 0.99 : 0.78, glow ? 0.97 : 0.76, 1, 0, 0, 0, 1, glow ? KIND.LIGHT : KIND.BUILDING);
  const nc = [INDIGO, [0.6, 0.14, 0.1], [0.3, 0.24, 0.2]][Math.floor(r() * 3)];
  for (let u = -0.8; u <= 0.81; u += 0.4) out(x + u, y + 2.05, z + 0.08, 0.18, 0.38, 0.03, nc[0], nc[1], nc[2], 1, 0, 0, 0, 1, KIND.OTHER, MOVE.FLAG);
  const lx = x + h.w * 0.32;
  if (night) { out(lx, y + 2.4, z + 0.3, 0.25, 0.32, 0.25, 1, 0.3, 0.12, 1, 0, 0, 0, 1, KIND.LIGHT); out(lx, y + 2.4, z + 0.4, 1.3, 1.3, 0.5, 1, 0.35, 0.15, 0.16, 0, 0, 0, 1, KIND.LIGHT); }
  else out(lx, y + 2.4, z + 0.3, 0.25, 0.32, 0.25, 0.72, 0.16, 0.1, 1, 0, 0, 0, 1, KIND.OTHER);
  // flowers in pots by the door: a chorus group each
  for (let k = 0; k < 3; k++) { const g = (h.seed + k) & 7, fc = [[0.8, 0.2, 0.3], [0.8, 0.7, 0.2], [0.7, 0.4, 0.7]][k]; out(x - h.w * 0.35 + k * 0.5, y + 0.35, z + 0.5, 0.22, 0.2, 0.22, fc[0], fc[1], fc[2], 1, 0, 0, 0, 1, KIND.OTHER, chorus(g)); }
}
// The street: people on foot, schoolchildren, a kei truck parked, now and then.
function* townLife(ctx, out, W, dLo, dHi) {
  for (const { i, wx0 } of cellsAround(ctx, 30, 6)) {
    const r = makeRng(hashInts(W.ws, 971, i));
    if (r() > 0.45) continue;
    const wx = wx0 + 30 * r();
    if (wOf(W, wx, K.TOWN) < 0.9 || !inX(ctx, wx, 6)) continue;
    const d = LANE_D + 1.2 + 1.6 * r();
    if (!inD(d, dLo, dHi)) continue;
    const v = r(), yaw = (r() < 0.5 ? 0 : Math.PI) + (r() - 0.5) * 0.5, y = W.H(wx, d), k = figK(d);
    if (v < 0.3) for (let j = 0; j < 2 + Math.floor(r() * 3); j++) yield* person(ctx, out, wx + j * 0.9 * k, y, d + (r() - 0.5) * 0.6, { what: 'school', k, size: 0.72, yaw, pose: 'walk', top: WHITE, legs: [0.14, 0.15, 0.26], hat: 'cap', hatC: [0.8, 0.7, 0.1], pack: j % 2 ? [0.72, 0.14, 0.14] : [0.1, 0.1, 0.12] });
    else if (v < 0.55) yield* person(ctx, out, wx, y, d, { what: 'walker', k, yaw, pose: 'walk', top: SHIRTS[Math.floor(r() * SHIRTS.length)], umbrella: r() < 0.3 ? UMBRELLAS[Math.floor(r() * UMBRELLAS.length)] : null, longHair: r() < 0.5 });
    else if (v < 0.7) yield* person(ctx, out, wx, y, d, { what: 'elder', k, yaw, pose: 'stoop', top: KIMONO[Math.floor(r() * KIMONO.length)], robe: [0.3, 0.28, 0.32], hat: 'cap', hatC: WHITE, tool: 'staff' });
    else if (v < 0.8) yield* keiTruck(ctx, out, wx, y, d + 0.6, { k: 1.4, yaw: r() < 0.5 ? 0 : Math.PI, seed: hashInts(W.ws, 972, i), body: WHITE, load: C.veg, night: isNight(ctx) });
  }
}
// The station: a platform along the line in the middle of most towns, under a canopy on posts, with
// its name board, a bench, vending machines, lamps (MOVE.CHASE) and passengers.
function stationOf(W, s) {
  return site(W, 'stn', s, () => {
    if (kindOf(W, s) !== K.TOWN) return null;
    const r = makeRng(hashInts(W.ws, 981, s));
    if (r() > 0.85) return null;
    const a = bnd(W, s), b = bnd(W, s + 1);
    return { x0: a + (b - a) * (0.35 + 0.2 * r()), len: 110 + 40 * r(), seed: hashInts(W.ws, 982, s) };
  });
}
function stationNear(W, wx, m = 0) { const s0 = Math.floor(wx / SECL); for (let s = s0 - 1; s <= s0 + 1; s++) { const st = stationOf(W, s); if (st && wx > st.x0 - m && wx < st.x0 + st.len + m) return st; } return null; }
function* station(ctx, out, W, pf) {
  const night = isNight(ctx), go = groveOut(out, 2 * (pf.seed & 1));
  const a = Math.max(0, pf.x0 - ctx.x0), b = Math.min(ctx.length, pf.x0 + pf.len - ctx.x0);
  if (b <= a) return;
  yield* platformLife(ctx, out, pf);
  const st = 0.45;
  for (let x = a + st / 2; x < b; x += st) {
    out(x, 0.5, -2.75, st * 0.7, 0.5, 0.1, 0.52, 0.51, 0.48, 1, 0, 0, 0, 1, KIND.OTHER);
    for (let d = 2.9; d < 8.6; d += 0.5) {
      const c = d > 3.3 && d < 3.65 ? [0.78, 0.66, 0.1] : d < 3.05 ? [0.76, 0.76, 0.74] : jitter([0.56, 0.55, 0.52], ctx.rng, 0.04);
      out(x, 1.02, -d, st * 0.7, 0.04, 0.32, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER);
    }
    if (out.due()) yield;
  }
  // the canopy over the middle of the platform: posts, a sloping roof, its dark underside
  const ca = pf.x0 + pf.len * 0.3, cb = pf.x0 + pf.len * 0.65;
  for (let wx = Math.ceil(ca / 9) * 9; wx < cb; wx += 9) {
    const x = wx - ctx.x0;
    if (x < -1 || x > ctx.length + 1) continue;
    strutM(go, x, 1.0, -8.0, x, 4.7, -8.0, 0.09, [0.3, 0.32, 0.36], 3, KIND.BUILDING, 0);
  }
  for (let wx = ca; wx < cb; wx += 0.7) {
    const x = wx - ctx.x0;
    if (x < 0 || x >= ctx.length) continue;
    for (let dd = 6.6; dd < 9.4; dd += 0.7) { const t = (dd - 6.6) / 2.8; go(x, 4.6 + 0.4 * t, -dd, 0.48, 0.06, 0.48, 0.38 - 0.1 * (1 - t), 0.4 - 0.1 * (1 - t), 0.44 - 0.1 * (1 - t), 1, 0, 0, 0, 1, KIND.BUILDING); }
    go(x, 4.55, -6.6, 0.48, 0.14, 0.08, 0.72, 0.72, 0.7, 1, 0, 0, 0, 1, KIND.BUILDING);
    if (out.due()) yield;
  }
  // lamps under the canopy and along the platform (MOVE.CHASE)
  for (let wx = Math.ceil(pf.x0 / 15) * 15; wx < pf.x0 + pf.len; wx += 15) {
    const x = wx - ctx.x0, cov = wx > ca && wx < cb;
    if (x < 0 || x >= ctx.length) continue;
    if (!cov) strutM(go, x, 1.0, -7.2, x, 4.6, -7.2, 0.06, [0.4, 0.42, 0.44], 3, KIND.BUILDING, 0);
    const ly = cov ? 4.45 : 4.5;
    if (night) { out(x, ly, -6.6, 0.6, 0.05, 0.12, 1, 0.97, 0.9, 1, 0, 0, 0, 1, KIND.LIGHT, MOVE.CHASE); out(x, ly - 0.1, -6.5, 1.3, 0.8, 0.5, 1, 0.97, 0.9, 0.12, 0, 0, 0, 1, KIND.LIGHT, MOVE.CHASE); }
    else out(x, ly, -6.6, 0.6, 0.05, 0.12, 0.7, 0.7, 0.68, 1, 0, 0, 0, 1, KIND.OTHER);
  }
  // the name board: white with a black band, on two posts
  const bx = pf.x0 + pf.len * 0.12 - ctx.x0;
  if (bx > -3 && bx < ctx.length + 3) {
    for (const u of [-1.3, 1.3]) strutM(go, bx + u, 1.0, -6.8, bx + u, 3.2, -6.8, 0.05, [0.4, 0.4, 0.42], 2, KIND.BUILDING, 0);
    for (let u = -1.5; u <= 1.51; u += 0.3) for (let v = 0; v < 3; v++) {
      const c = v === 1 ? [0.12, 0.12, 0.14] : v === 0 ? [0.1, 0.5, 0.3] : [0.78, 0.78, 0.76];
      out(u + bx, 2.6 + v * 0.24, -6.78, 0.2, 0.13, 0.03, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER);
    }
  }
  for (let u = -5; u <= 5; u += 0.5) out(pf.x0 + pf.len * 0.5 + u - ctx.x0, 1.5, -8.0, 0.35, 0.06, 0.25, 0.3, 0.28, 0.24, 1, 0, 0, 0, 1, KIND.OTHER);
  yield* vending(ctx, out, pf.x0 + pf.len * 0.62 - ctx.x0, 1.0, 8.2, pf.seed);
  // the station building behind the platform's end
  const hx = pf.x0 + pf.len * 0.85;
  if (inX(ctx, hx, 10)) yield* jhouse(ctx, go, hx - ctx.x0, 12.5, { w: 12, dep: 6, storeys: 1, yaw: 0, style: 2, hip: false, y: 0.9, s: 0.3, rng: makeRng(pf.seed), lit: night ? 0.8 : 0, seed: pf.seed });
}
// A small station's passengers: a handful waiting on the platform, life size (they are seven
// metres from the window).
function* platformLife(ctx, out, pf) {
  const r = makeRng(hashInts(pf.seed, 61)), sx = pf.x0 + pf.len * 0.45;
  const n = 4 + Math.floor(r() * 4);
  for (let j = 0; j < n; j++) {
    const wx = sx + (r() - 0.5) * (j < 3 ? 16 : pf.len * 0.7), d = 6.9 + 0.9 * r(), v = r(), yaw = -1.57 + (r() - 0.5) * 1.6;
    const top = SHIRTS[Math.floor(r() * SHIRTS.length)], um = r() < 0.25;
    if (v < 0.25) yield* person(ctx, out, wx, 1.04, d, { what: 'platform', k: 1, size: 0.74, yaw, top: WHITE, legs: [0.14, 0.15, 0.26], hat: 'cap', hatC: [0.8, 0.7, 0.1], pack: r() < 0.5 ? [0.72, 0.14, 0.14] : [0.1, 0.1, 0.12] });
    else if (v < 0.5) yield* person(ctx, out, wx, 1.04, d, { what: 'platform', k: 1, yaw, top: [0.16, 0.17, 0.22], legs: [0.14, 0.15, 0.2] });
    else if (v < 0.75) yield* person(ctx, out, wx, 1.04, d, { what: 'platform', k: 1, yaw, top, robe: [0.3, 0.3, 0.4], longHair: true, umbrella: um && d > 7.2 ? UMBRELLAS[Math.floor(r() * UMBRELLAS.length)] : null });
    else yield* person(ctx, out, wx, 1.04, d, { what: 'platform', k: 1, yaw, pose: 'stoop', top, robe: [0.36, 0.3, 0.3], hat: 'cap', hatC: WHITE, tool: 'staff', arms: 'fwd' });
  }
}
// Level crossings: one beyond each station, and now and then one in the terraces.
const CXCELL = 1900;
function crossingSite(W, i) {
  return site(W, 'cx', i, () => {
    const r = makeRng(hashInts(W.ws, 1751, i));
    // (beyond the end of a station's platform, if one ends in this cell)
    for (let s = Math.floor(i * CXCELL / SECL) - 1; s <= Math.floor((i + 1) * CXCELL / SECL) + 1; s++) {
      const st = stationOf(W, s);
      if (!st) continue;
      const cx = st.x0 + st.len + 45;
      if (cx >= i * CXCELL && cx < (i + 1) * CXCELL) return { wx: cx, seed: hashInts(W.ws, 1752, i) };
    }
    const wx = (i + 0.15 + 0.7 * r()) * CXCELL, k = kindAt(W, wx);
    if (stationNear(W, wx, 260)) return null;
    if (k !== K.TERRACE || r() > 0.4 || !pure(W, wx, K.TERRACE, 30)) return null;
    return { wx, seed: hashInts(W.ws, 1752, i) };
  });
}
function crossingNear(W, wx, m) {
  const i = Math.floor(wx / CXCELL);
  for (let k = i - 1; k <= i + 1; k++) { const c = crossingSite(W, k); if (c && Math.abs(c.wx - wx) < m) return c; }
  return null;
}
function* crossing(ctx, out, W) {
  for (let i = Math.floor((ctx.x0 - 20) / CXCELL); i <= Math.floor((ctx.x0 + ctx.length + 20) / CXCELL); i++) {
    const c = crossingSite(W, i);
    if (!c || !inX(ctx, c.wx, 14)) continue;
    const x = c.wx - ctx.x0, r = makeRng(c.seed), yel = [0.8, 0.66, 0.08], blk = [0.08, 0.08, 0.08];
    const yL = (d) => Math.max(W.H(c.wx, d), d < 9 ? lerp(0.05, -1.1, (d - 4) / 5) : -9) + 0.34;
    // the lane, from the rails out to the fields
    for (let d = 6.2; d < 29.5; d += 0.8) for (const u of [-1.2, 1.2]) { const cc = jitter(C.road, ctx.rng, 0.05); out(x + u, yL(d) - 0.06, -d, 1.3, 0.1, 0.6, cc[0], cc[1], cc[2], 1, 0, 0, 0, 1, KIND.GROUND); }
    if (out.due()) yield;
    for (const sg of [-1, 1]) {
      const px = x + sg * 3.1, pd = 7.2, y0 = yL(pd) - 0.1, z = -pd;
      // the post, striped; the saltire; the two red lamps
      for (let s = 0; s < 8; s++) beam(out, px, y0 + s * 0.47, z, px, y0 + (s + 1) * 0.47, z, 0.07, s % 2 ? blk : yel, 1, 1, KIND.OTHER);
      for (const sl of [-1, 1]) for (let s = 0; s < 4; s++) {
        const t0 = s / 4 - 0.5, t1 = (s + 1) / 4 - 0.5;
        beam(out, px + t0 * 1.5, y0 + 3.45 + sl * t0 * 1.0, z + 0.1, px + t1 * 1.5, y0 + 3.45 + sl * t1 * 1.0, z + 0.1, 0.06, s % 2 ? blk : yel, 1, 1, KIND.OTHER);
      }
      for (const u of [-0.32, 0.32]) {
        out(px + u, y0 + 2.6, z + 0.12, 0.13, 0.13, 0.06, 1, 0.12, 0.06, 1, 0, 0, 0, 1, KIND.LIGHT, MOVE.CHASE);
        out(px + u, y0 + 2.6, z + 0.16, 0.5, 0.5, 0.2, 1, 0.12, 0.06, 0.16, 0, 0, 0, 1, KIND.LIGHT, MOVE.CHASE);
        out(px + u, y0 + 2.6, z + 0.04, 0.2, 0.2, 0.05, 0.08, 0.08, 0.08, 1, 0, 0, 0, 1, KIND.OTHER);
      }
      // the barrier, down across its half of the lane
      for (let s = 0; s < 6; s++) beam(out, px - sg * s * 0.5, y0 + 1.05, z - 0.5, px - sg * (s + 1) * 0.5, y0 + 1.05, z - 0.5, 0.05, s % 2 ? blk : yel, 1, 1, KIND.OTHER);
    }
    // waiting behind the barrier
    const k = 1.15, v = r();
    if (v < 0.4) yield* keiTruck(ctx, out, c.wx - 0.9, yL(14) + 0.05, 14.5, { k: 1.1, yaw: -1.57, seed: hashInts(c.seed, 3), body: WHITE, load: C.veg, night: isNight(ctx) });
    else if (v < 0.7) yield* cyclist(ctx, out, c.wx - 0.8, yL(10.5), 10.8, { what: 'crossing', k, yaw: -1.2, night: isNight(ctx), top: WHITE, hat: 'cap', hatC: WHITE, pack: [0.14, 0.14, 0.2] });
    else { yield* person(ctx, out, c.wx - 1.2, yL(10), 10.2, { what: 'crossing', k, yaw: -1.3, top: SHIRTS[Math.floor(r() * SHIRTS.length)], legs: [0.3, 0.3, 0.36], hat: 'kasa' }); yield* dog(ctx, out, c.wx - 2.3, yL(10), 10.0, -0.6, k); }
    for (let j = 0; j < 2; j++) {
      if (r() < 0.3) continue;
      yield* person(ctx, out, c.wx + 0.6 + j * 0.9, yL(9.6), 9.7 + j * 0.5, { what: 'crossing', k, size: 0.74, yaw: -1.57 + (r() - 0.5) * 0.6, top: WHITE, legs: [0.14, 0.15, 0.26], hat: 'cap', hatC: [0.8, 0.7, 0.1], pack: j ? [0.72, 0.14, 0.14] : [0.1, 0.1, 0.12], umbrella: r() < 0.6 ? UMBRELLAS[Math.floor(r() * UMBRELLAS.length)] : null });
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Level 1
// ---------------------------------------------------------------------------------------------
// Scale: a torii vast enough to frame Fuji's summit, standing on the plain in front of it.
function* giantTorii(ctx, out, W, dLo, dHi, scale) {
  const d = 2300;
  if (!inD(d, dLo, dHi)) return;
  const i0 = Math.floor((ctx.x0 - 3000) / FCELL), i1 = Math.floor((ctx.x0 + ctx.length + 3000) / FCELL);
  for (let i = i0; i <= i1; i++) {
    const r = makeRng(hashInts(W.ws, 3050, i));
    if (r() > 0.75) continue;
    const wx = (i + 0.2 + 0.6 * r()) * FCELL;
    if (!inX(ctx, wx, 1600)) continue;
    const H = (3450 / FUJI_D) * d * (1.1 + 0.25 * scale);
    yield* torii(ctx, out, wx - ctx.x0, W.H(wx, d) - 2, d, H, KIND.SURREAL, 0);
  }
}
// Topology: carp the size of airships swimming through the sky.
function* skyCarp(ctx, out, W, dLo, dHi, topo) {
  for (const { i, wx0 } of cellsAround(ctx, 1500, 300)) {
    const r = makeRng(hashInts(W.ws, 2301, i));
    if (r() > 0.6 * topo + 0.2) continue;
    const wx = wx0 + 1500 * r(), d = 800 + 1700 * r();
    if (!inD(d, dLo, dHi)) continue;
    const L = 80 + 120 * r(), y = 120 + 260 * r(), dir = r() < 0.5 ? 1 : -1;
    const col = [[0.09, 0.09, 0.12], [0.78, 0.15, 0.1], [0.12, 0.26, 0.64], [0.8, 0.5, 0.1]][Math.floor(r() * 4)];
    const n = 18, ph = r() * 6, rb = L * 0.09;
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const px = wx + dir * (t - 0.5) * L, py = y + L * 0.06 * Math.sin(t * 4 + ph);
      const rr = rb * (t < 0.15 ? 0.75 + t : 1 - 0.55 * (t - 0.15));
      const c = k % 3 === 1 ? mul3(col, 0.75) : col;
      out(px - ctx.x0, py, -(d + L * 0.04 * Math.cos(t * 3 + ph)), L / n * 0.75, rr, rr * 0.9, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.SURREAL, MOVE.FLAG);
    }
    const hx = wx - dir * L * 0.45;
    for (const sz of [-1, 1]) out(hx - ctx.x0, y + rb * 0.2, -(d + sz * rb * 0.85), rb * 0.3, rb * 0.3, rb * 0.1, 0.8, 0.8, 0.78, 1, 0, 0, 0, 1, KIND.SURREAL, MOVE.FLAG);
    for (const sy of [-1, 1]) out(wx + dir * L * 0.55 - ctx.x0, y + sy * rb * 0.5, -d, L * 0.07, rb * 0.5, rb * 0.15, col[0], col[1], col[2], 1, 0, 0, 0, 1, KIND.SURREAL, MOVE.FLAG);
    if (out.due()) yield;
  }
}
// Topology, at dusk and by night: paper lanterns rising from a village into the sky.
function* risingLanterns(ctx, out, W, v, dLo, dHi, topo) {
  const r = makeRng(hashInts(v.seed, 41));
  const n = 18 + Math.floor(30 * r() * topo);
  for (let k = 0; k < n; k++) {
    const wx = v.cx + (r() - 0.5) * v.R * 2.4, d = v.dc + (r() - 0.5) * v.Rd * 2;
    const y = 12 + Math.pow(r(), 1.5) * 260;
    if (!inD(d, dLo, dHi) || !inX(ctx, wx, 0)) continue;
    const c = r() < 0.7 ? [1, 0.62, 0.26] : [1, 0.8, 0.45];
    out(wx - ctx.x0, y, -d, 0.45, 0.55, 0.45, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.LIGHT, MOVE.VAPOUR);
    out(wx - ctx.x0, y, -(d + 0.3), 1.8, 1.8, 0.8, c[0], c[1], c[2], 0.13, 0, 0, 0, 1, KIND.LIGHT, MOVE.VAPOUR);
  }
  if (out.due()) yield;
}

// ---------------------------------------------------------------------------------------------
// Along the line: the lane and its poles, people and vehicles on it, flowers, birds
// ---------------------------------------------------------------------------------------------
// Utility poles along the lane every 32 m in every land section, strung with a tangle of wires
// (more in the towns, with transformers and street lamps by night).
function* poles(ctx, out, W, dLo, dHi) {
  const night = isNight(ctx), PC = 32;
  for (const { i, wx0 } of cellsAround(ctx, PC, PC + 2)) {
    const wx = wx0 + 3, wn = wx + PC;
    if (wOf(W, wx, K.COAST) > 0.4 || stationNear(W, wx, 10)) continue;
    const pd = LANE_D + 3.4;
    if (!inD(pd, dLo, dHi)) continue;
    const townish = wOf(W, wx, K.TOWN) > 0.5;
    const y = W.H(wx, pd), x = wx - ctx.x0, z = -pd;
    const pr = Math.max(0.15, 0.0006 * pd), cg = [0.6, 0.6, 0.58];
    if (inX(ctx, wx, 3)) {
      strut(out, x, y - 0.3, z, x, y + 11.5, z, pr, cg, 6, 1, KIND.MAST);
      for (const [ay, al] of [[10.6, 1.0], [9.6, 0.8]]) strut(out, x, y + ay, z + al, x, y + ay, z - al, 0.07, [0.35, 0.35, 0.36], 2, 1, KIND.MAST);
      if (townish && (i % 3) === 0) for (const sz of [-1, 1]) out(x + 0.35, y + 8, z + sz * 0.35, 0.28, 0.42, 0.28, 0.5, 0.52, 0.5, 1, 0, 0, 0, 1, KIND.MAST);
      if (night && (townish || (i % 4) === 0)) {
        strut(out, x, y + 7.5, z, x, y + 7.8, z + 1.4, 0.05, [0.4, 0.4, 0.4], 2, 1, KIND.MAST);
        out(x, y + 7.75, z + 1.45, 0.14, 0.07, 0.14, LAMP[0], LAMP[1], LAMP[2], 1, 0, 0, 0, 1, KIND.LIGHT, MOVE.CHASE);
        out(x, y + 7.6, z + 1.5, 0.8, 0.8, 0.4, LAMP[0], LAMP[1], LAMP[2], 0.15, 0, 0, 0, 1, KIND.LIGHT, MOVE.CHASE);
      }
    }
    if (wOf(W, wn, K.COAST) > 0.4 || stationNear(W, wn, 10)) continue;
    const yn = W.H(wn, pd), xn = wn - ctx.x0, wr = Math.max(0.022, 0.00045 * pd);
    const set = townish ? [[10.6, 0.8, 0.5, 1], [10.6, 0.25, 0.5, 1], [10.6, -0.6, 0.5, 1], [9.6, 0.6, 0.4, 1], [9.6, -0.5, 0.4, 1], [7.0, 0.15, 0.7, 2.2], [6.2, -0.2, 0.9, 1.6]] : [[10.6, 0.8, 0.5, 1], [10.6, -0.6, 0.5, 1], [7.0, 0.15, 0.7, 2]];
    for (const [ay, dz, sag, rr] of set) {
      const NS = 8;
      for (let s = 0; s < NS; s++) {
        const t0 = s / NS, t1 = (s + 1) / NS;
        const ya = lerp(y, yn, t0) + ay - sag * 4 * t0 * (1 - t0), yb = lerp(y, yn, t1) + ay - sag * 4 * t1 * (1 - t1);
        strut(out, lerp(x, xn, t0), ya, z + dz, lerp(x, xn, t1), yb, z + dz, wr * rr, [0.12, 0.12, 0.12], 1, 1, KIND.WIRE);
      }
    }
    // the service drops to the front row of a town's houses
    if (townish && (i % 2) === 0) for (let s = 0; s < 3; s++) strut(out, x + s * 0.5, y + 6.2 - s, z, x + 4 + s * 3, y + 5.6, z - 4.5, wr, [0.12, 0.12, 0.12], 3, 1, KIND.WIRE);
    if (out.due()) yield;
  }
}
// On the lane: cyclists riding (MOVE.RIDE: each within a few metres of its ride cell's middle, facing
// the cell's way, on that way's side of the lane, only where the lane runs level for 72 m each side,
// which it does in every land section: it is dead level), kei trucks parked by fields (MOVE.STILL).
function* laneLife(ctx, out, W, dLo, dHi) {
  const night = isNight(ctx);
  for (const { i, wx0 } of cellsAround(ctx, 24, 8)) {
    const c = rideCell(wx0 + 12), r = makeRng(hashInts(W.ws, 2401, i));
    const k = kindAt(W, c.wx), p = k === K.TOWN ? 0.16 : 0.08;
    if (r() > p || !inX(ctx, c.wx, 6)) continue;
    if (wOf(W, c.wx - 76, K.COAST) > 0 || wOf(W, c.wx + 76, K.COAST) > 0 || wOf(W, c.wx, K.COAST) > 0) continue;
    const ride = !crossingNear(W, c.wx, 80) && !stationNear(W, c.wx, 80);
    const d = LANE_D + (c.dir > 0 ? -0.7 : 0.7), wx = c.wx + (r() - 0.5) * 6;
    if (!inD(d, dLo, dHi)) continue;
    const u = r();
    yield* cyclist(ctx, out, wx, W.H(wx, d), d, { ride, yaw: c.dir > 0 ? 0 : Math.PI, night, top: u < 0.3 ? WHITE : SHIRTS[Math.floor(r() * SHIRTS.length)], hat: u < 0.3 ? 'cap' : u < 0.5 ? 'kasa' : null, hatC: WHITE, pack: u < 0.3 ? [0.1, 0.1, 0.12] : null, size: u < 0.3 ? 0.8 : 1, k: figK(d) * 1.1, frame: [[0.6, 0.62, 0.64], [0.7, 0.2, 0.2], [0.2, 0.3, 0.6]][i % 3] });
  }
  for (const { i, wx0 } of cellsAround(ctx, 170, 10)) {
    const r = makeRng(hashInts(W.ws, 2411, i));
    if (r() > 0.35) continue;
    const wx = wx0 + 20 + 130 * r(), k = kindAt(W, wx);
    if (k === K.COAST || k === K.TOWN || wOf(W, wx, k) < 0.95 || !inX(ctx, wx, 6)) continue;
    const d = LANE_D + 0.4;
    if (!inD(d, dLo, dHi)) continue;
    yield* keiTruck(ctx, tagOut(out, MOVE.STILL), wx, W.H(wx, d) + 0.02, d, { k: 1.4, yaw: r() < 0.5 ? 0 : Math.PI, seed: hashInts(W.ws, 2412, i), body: WHITE, load: k === K.TERRACE ? C.teaLit : C.veg, night });
    if (r() < 0.6) yield* farmer(ctx, out, wx + 3.5, W.H(wx, d + 3), d + 3, { yaw: -1.57, bent: false, shirt: SHIRTS[i % 6], k: figK(d) * 1.1 });
  }
}
// Flowers in chorus groups: along the lane's far edge and the valley stream's banks, rape blossom in
// spring, hydrangeas in summer, red spider lilies in autumn. Each clump answers the beat as one of
// eight groups, by its place.
const BLOOMS = [[[0.8, 0.72, 0.1], [0.78, 0.66, 0.08]], [[0.42, 0.48, 0.78], [0.62, 0.45, 0.72], [0.76, 0.5, 0.62]], [[0.8, 0.12, 0.06], [0.78, 0.18, 0.08]]];
function* flowers(ctx, out, W, dLo, dHi) {
  for (const { i, wx0 } of cellsAround(ctx, 5, 2)) {
    const r = makeRng(hashInts(W.ws, 2421, i));
    if (r() > 0.4) continue;
    const wx = wx0 + 5 * r(), k = kindAt(W, wx);
    if (k === K.COAST || (k === K.TOWN && r() < 0.7) || !inX(ctx, wx, 1)) continue;
    let d = LANE_D + 2.6 + 0.8 * r();
    if (k === K.VALLEY && r() < 0.6) { const d0 = valleyFoot(W, wx), sd = streamD(W, wx, d0), sw = streamW(W, wx); d = sd + (r() < 0.5 ? -1 : 1) * (sw / 2 + 0.8 + r()); }
    if (!inD(d, dLo, dHi)) continue;
    const se = seasonAt(W, wx), list = BLOOMS[se], c0 = list[Math.floor(r() * list.length)], g = chorus(hashInts(Math.floor(wx / 5), Math.round(d), 3) & 7);
    // (each a head on its own green stalk, twice as many and half the size they were: three balls
    // a third of a metre across were red blobs lying on the verge)
    const sz = Math.max(se === 1 ? 0.2 : 0.14, 0.001 * d), y = W.H(wx, d), n = se === 1 ? 6 : 9, tr = Math.max(0.03, 0.0005 * d);
    for (let j = 0; j < n; j++) {
      const c = jitter(c0, r, 0.1), fx = wx - ctx.x0 + (r() - 0.5) * 2, fz = -(d + (r() - 0.5) * 0.9), fh = 0.4 + 0.4 * r();
      strutM(out, fx, y, fz, fx + (r() - 0.5) * 0.15, y + fh, fz, tr, [0.24, 0.4, 0.14], 1, KIND.OTHER, g);
      out(fx, y + fh + sz * 0.4, fz, sz * (se === 1 ? 1.25 : 1), sz * 0.7, sz, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER, g);
    }
  }
}
// Birds on the wing within 84 m of the line: a kite soaring over the valley, herons and egrets
// beating slowly along the streams and terraces, gulls over the shore, crows over the town.
function* birds(ctx, out, W, dLo, dHi) {
  for (const { i, wx0 } of cellsAround(ctx, FLY_CELL, 0)) {
    const c = flightCell(wx0 + FLY_CELL / 2), r = makeRng(hashInts(W.ws, 2431, i));
    if (!inX(ctx, c.wx, 0)) continue;
    const k = kindAt(W, c.wx), u = r();
    const p = k === K.COAST ? 0.09 : k === K.TOWN ? 0.03 : 0.06;
    if (u > p) continue;
    const d = 42 + 36 * r();
    if (!inD(d, dLo, dHi)) continue;
    const x = c.wx - ctx.x0 + (r() - 0.5) * 6, gy = Math.max(SEA, W.H(c.wx, d));
    if (k === K.VALLEY && r() < 0.5) flier(out, x, gy + 22 + 20 * r(), -d, c.dir, FUJI_FLY.kite, FLIGHT.SOAR);
    else if (k === K.VALLEY) flier(out, x, gy + 6 + 6 * r(), -d, c.dir, FUJI_FLY.heron, FLIGHT.STEADY);
    else if (k === K.TERRACE) flier(out, x, gy + 7 + 8 * r(), -d, c.dir, FUJI_FLY.egret, FLIGHT.STEADY);
    else if (k === K.COAST) {
      const n = 1 + Math.floor(r() * 3);
      for (let j = 0; j < n; j++) flier(out, x + (j - 1) * 4, gy + 5 + 12 * r(), -(d + (r() - 0.5) * 6), c.dir, FUJI_FLY.gull, FLIGHT.STEADY);
    } else flier(out, x, gy + 14 + 8 * r(), -d, c.dir, FUJI_FLY.crow, FLIGHT.BURST);
  }
  if (out.due()) yield;
}
// The birds on the wing, drawn as large as they always were here (span as drawn, m). They were a
// round body as long as a wing with two straight bars for wings; now flier() below.
const FUJI_FLY = {
  // a black kite over the valley: brown, a pale head, a shallow forked tail, fingered tips
  kite: { span: 7.7, len: 3.2, chord: 0.3, sweep: 0.1, fingers: 4, tail: 'fork', pose: 'glide', dh: 0.08, body: [0.34, 0.24, 0.16], head: [0.5, 0.44, 0.36], bill: [0.16, 0.14, 0.1], billL: 0.05, wing: [0.3, 0.22, 0.15], hand: [0.24, 0.18, 0.13], tip: [0.07, 0.06, 0.05], tailC: [0.36, 0.26, 0.17], broad: 1, trail: [0.2, 0.15, 0.11] },
  // a grey heron, neck drawn back and legs trailing, broad bowed wings with black flight feathers
  heron: { span: 7.2, len: 3.0, chord: 0.34, sweep: 0.12, fingers: 3, tail: 'short', pose: 'up', up: 0.55, neck: 'fold', legs: [0.3, 0.28, 0.22], body: [0.5, 0.52, 0.56], head: [0.72, 0.72, 0.72], bill: [0.7, 0.6, 0.2], billL: 0.12, wing: [0.46, 0.48, 0.52], hand: [0.3, 0.31, 0.34], tip: [0.1, 0.1, 0.11], broad: 1 },
  // an egret: all white, neck drawn back, black legs trailing
  egret: { span: 6.7, len: 2.8, chord: 0.3, sweep: 0.12, fingers: 3, tail: 'short', pose: 'up', up: 0.55, neck: 'fold', legs: [0.1, 0.1, 0.1], body: [0.8, 0.8, 0.78], bill: [0.78, 0.66, 0.12], billL: 0.11, wing: [0.79, 0.79, 0.77], hand: [0.74, 0.74, 0.72], broad: 1 },
  // a black-tailed gull: white, grey wings with black tips, long and narrow
  gull: { span: 5.7, len: 2.3, chord: 0.22, sweep: 0.2, tail: 'wedge', pose: 'up', up: 0.5, body: [0.8, 0.8, 0.78], bill: [0.8, 0.68, 0.12], billL: 0.07, wing: [0.55, 0.57, 0.6], hand: [0.5, 0.52, 0.56], tip: [0.07, 0.07, 0.08], tailC: [0.78, 0.78, 0.76] },
  // a jungle crow over the town: black, fingered, a rounded tail
  crow: { span: 4.8, len: 2.6, chord: 0.3, sweep: 0.06, fingers: 4, tail: 'wedge', pose: 'up', up: 0.6, body: [0.08, 0.08, 0.09], bill: [0.06, 0.06, 0.06], billL: 0.08, wing: [0.07, 0.07, 0.08], tip: [0.05, 0.05, 0.06] },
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


// The line's own edge: a pale cess strip, the boundary fence (beyond 6 m), posts as struts.
function* lineside(ctx, out, W) {
  const tStep = 0.45 / Math.min(1, Math.sqrt(out.density));
  for (let x = tStep / 2; x < ctx.length; x += tStep) {
    const y = Math.max(W.H(ctx.x0 + x, 4.5), -0.6) + 0.12;
    out(x, y, -4.5, tStep * 0.68, 0.1, 0.22, 0.6, 0.59, 0.55, 1, 0, 0, 0, 1, KIND.OTHER);
    if (out.due()) yield;
  }
  const FD = 7.6;
  for (const { x } of cellsAround(ctx, 2.6, 0)) {
    const wx = ctx.x0 + x;
    if (x < 0 || x >= ctx.length || crossingNear(W, wx, 4.4) || stationNear(W, wx, 2)) continue;
    const y0 = W.H(wx, FD);
    strut(out, x, y0 - 0.1, -FD, x, y0 + 1.25, -FD, 0.05, [0.5, 0.5, 0.48], 2, 1, KIND.FENCE);
    if (out.due()) yield;
  }
  const mStep = 0.35 / Math.min(1, Math.sqrt(out.density));
  for (let x = mStep / 2; x < ctx.length; x += mStep) {
    const wx = ctx.x0 + x;
    if (crossingNear(W, wx, 4.2) || stationNear(W, wx, 2)) continue;
    const y0 = W.H(wx, FD);
    for (const t of [0.5, 1.1]) out(x, y0 + t, -FD, mStep * 0.66, 0.012, 0.012, 0.3, 0.3, 0.28, 0.9, 0, 0, 0, 1, KIND.FENCE);
    if (out.due()) yield;
  }
}
function* stations(ctx, out, W) {
  const s0 = Math.floor(ctx.x0 / SECL);
  for (let s = s0 - 1; s <= s0 + 1; s++) { const pf = stationOf(W, s); if (pf) yield* station(ctx, out, W, pf); }
}

// Houses in the mid distance: clusters among the fields of the terrace and town sections and on the
// floors of the side valleys.
const MHC = 420;
function hamlet(W, i) {
  return site(W, 'ham', i, () => {
    const r = makeRng(hashInts(W.ws, 1801, i));
    const cx = (i + 0.2 + 0.6 * r()) * MHC, k = kindAt(W, cx);
    if (k === K.COAST || r() > (k === K.TOWN ? 0.95 : k === K.TERRACE ? 0.55 : 0.2)) return null;
    const dc = 330 + 1600 * Math.pow(r(), 1.3);
    const s = surface(W, cx, dc);
    if (s.t === T.SEA || s.t === T.WOOD) return null;
    const n = (k === K.TOWN ? 10 : 4) + Math.floor(r() * 10), R = 40 + 60 * r(), houses = [];
    for (let j = 0; j < n; j++) houses.push({ wx: cx + (r() - 0.5) * 2 * R, d: dc + (r() - 0.5) * R, w: 9 + 4 * r(), dep: 7 + 3 * r(), yaw: (r() - 0.5) * 0.2, style: Math.floor(r() * 4), seed: hashInts(W.ws, 1802, i, j) });
    return { cx, dc, R, Rd: R / 2, houses, seed: hashInts(W.ws, 1803, i) };
  });
}
function* hamlets(ctx, out, W, dLo, dHi, topo) {
  const lit = litShare(ctx);
  for (const { i } of cellsAround(ctx, MHC, 150)) {
    const h = hamlet(W, i);
    if (!h) continue;
    for (const hs of h.houses) {
      if (!inD(hs.d, dLo, dHi) || !inX(ctx, hs.wx, 12)) continue;
      const S = surface(W, hs.wx, hs.d);
      if (S.t === T.SEA || S.t === T.WOOD) continue;
      yield* jhouse(ctx, groveOut(out, placedGroup(false, hs.wx, hs.d) ^ 1), hs.wx - ctx.x0, hs.d, { w: hs.w, dep: hs.dep, storeys: 2, yaw: hs.yaw, style: hs.style, hip: true, y: S.y, s: Math.max(0.5, detail(out, hs.d, 1.6)), rng: makeRng(hs.seed), lit, seed: hs.seed, windows: lit > 0 });
    }
    if (topo > 0 && isNight(ctx) && h.houses.length > 6) yield* risingLanterns(ctx, out, W, { seed: h.seed, cx: h.cx, R: h.R, dc: h.dc, Rd: h.Rd }, dLo, dHi, topo);
  }
}

// The far band: ridges in aerial perspective and the sea, sampled by distance. The terrain and the
// colour fields are tabulated on a grid over the chunk and interpolated per splat (they change over
// hundreds of metres, and the sums are dear).
function* fillFar(ctx, out, W) {
  out.limit = Infinity;
  const n = out.left();
  const rng = ctx.rng, L = ctx.length, dn = ctx.zNear, df = ctx.zFar;
  const Z = Math.log(df / dn);
  const GX = 100, NX = Math.ceil(L / GX) + 2, GQ = 1.02, ND = Math.ceil(Math.log((df + 700) / dn) / Math.log(GQ)) + 2;
  const gy = new Float32Array(NX * ND), gf = new Float32Array(NX * ND), gt = new Float32Array(NX * ND);
  const dOf = (b) => dn * Math.pow(GQ, b);
  for (let a = 0; a < NX; a++) {
    const wx = ctx.x0 + (a - 0.5) * GX;
    for (let b = 0; b < ND; b++) {
      const d = dOf(b), k = a * ND + b;
      gy[k] = W.H(wx, d);
      gf[k] = noise2(wx / 1300, d / 900, W.ws + 1301);
      gt[k] = smooth(0.66, 0.74, noise2(wx / 2300, d / 1500, W.ws + 1302)) * (1 - wOf(W, wx, K.COAST));
    }
    if ((a & 7) === 7) yield;
  }
  const iLogQ = 1 / Math.log(GQ);
  for (let i = 0; i < n; i++) {
    const d = dn * Math.pow(df / dn, (i + rng()) / n), x = rng() * L, wx = ctx.x0 + x;
    const dens = (n / d / Z) / L;
    const r = clamp(Math.sqrt(2.8 / (Math.PI * dens)), 0.0012 * d, 0.03 * d);
    const fa = x / GX + 0.5, a0 = Math.min(NX - 2, Math.floor(fa)), ua = fa - a0;
    const fb = Math.log(d / dn) * iLogQ, b0 = Math.min(ND - 2, Math.max(0, Math.floor(fb))), ub = fb - b0;
    const k00 = a0 * ND + b0, k10 = k00 + ND, k01 = k00 + 1, k11 = k10 + 1;
    const bil = (g) => (g[k00] * (1 - ua) + g[k10] * ua) * (1 - ub) + (g[k01] * (1 - ua) + g[k11] * ua) * ub;
    const y = bil(gy);
    if (y < SEA) {
      const c = seaColor(W, wx, d, rng);
      out(x, SEA, -d, r * 1.8, r * 0.04, r * 0.6, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.GROUND);
      if (out.due()) yield;
      continue;
    }
    const dd = dOf(b0 + 1) - dOf(b0);
    const sx = ((gy[k10] - gy[k00]) * (1 - ub) + (gy[k11] - gy[k01]) * ub) / GX;
    const sd = ((gy[k01] - gy[k00]) * (1 - ua) + (gy[k11] - gy[k10]) * ua) / dd;
    let nx = -sx, ny = 1, nz = sd;
    const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
    const t = bil(gf);
    let c0 = lerp(C.farField[0], C.farField2[0], t), c1 = lerp(C.farField[1], C.farField2[1], t), c2 = lerp(C.farField[2], C.farField2[2], t);
    const town = bil(gt);
    if (town > 0 && rng() < town * 0.8) { const kk = 0.85 + 0.3 * rng(); c0 = C.farTown[0] * kk; c1 = C.farTown[1] * kk; c2 = C.farTown[2] * kk; }
    const hl = smooth(6, 50, y - SEA);
    c0 = lerp(c0, C.farHill[0], hl); c1 = lerp(c1, C.farHill[1], hl); c2 = lerp(c2, C.farHill[2], hl);
    // (the woods on the ridges: a darker mottle, crowns too small to draw one by one)
    if (hl > 0.5 && rng() < 0.4) { c0 *= 0.75; c1 *= 0.8; c2 *= 0.8; }
    const lt = (0.45 + 0.7 * Math.max(0, nx * SUN[0] + ny * SUN[1] + nz * SUN[2])) * (0.95 + 0.1 * rng());
    // The skyline. A disc lying in a slope stands up past its own middle by its radius times the
    // slope, and these discs are tens of metres across: where a ridge tops out, the ones on the
    // crest and just behind it stood over it as slanting wisps, a jagged edge against the sky and
    // against Fuji. So: where nothing behind a sample rises above the line of sight through it
    // (it is on a crest, or behind one), it is drawn level and low, a flat lens whose top is the
    // crest; everywhere else the disc hangs from its sample by what it would stand up.
    let crest = true;
    for (let m = 2; m <= 8 && crest; m += 2) {
      const b = b0 + m;
      if (b >= ND - 1) break;
      const yb = gy[a0 * ND + b] * (1 - ua) + gy[a0 * ND + ND + b] * ua;
      if ((yb - CAMY) / dOf(b) > (y - CAMY) / d - 0.002) crest = false;
    }
    if (crest) { out(x, y - r * 0.62, -d, r * 1.05, r * 0.36, r * 0.5, c0 * lt, c1 * lt, c2 * lt, 1, 0, 0, 0, 1, KIND.GROUND); if (out.due()) yield; continue; }
    const w = 1 + ny, ql = Math.hypot(nz, nx, w);
    out(x, y - 1.3 * r * (1.2 * Math.abs(nx) + 0.7 * Math.abs(nz)), -d, r * 1.2, r * 0.15, r * 0.7, c0 * lt, c1 * lt, c2 * lt, 1, nz / ql, 0, -nx / ql, w / ql, KIND.GROUND);
    if (out.due()) yield;
  }
}
// (the cone lattice reads the land's height under the backdrop's foot; there is no Fuji in the
// scrolling world, so no cones to leave room for)
function fujisFor() { return []; }
function baseAt(W, wx, d) { return W.H(wx, d); }

// ---------------------------------------------------------------------------------------------
// Bands
// ---------------------------------------------------------------------------------------------
function* trackside(ctx0, emit) {
  const [ctx, W] = local(ctx0);
  const out = makeOut(ctx, emit, { zMargin: 1, detailK: 1.2 });
  const dz = ctx.dials || {};
  out.limit = ctx.count * 0.55;
  yield* overheadLine(ctx, out, ctx.beatMetres || 56, { d: 3.7 });
  // the people first: nothing later may crowd them out
  yield* crossing(ctx, out, W);
  yield* stations(ctx, out, W);
  yield* laneLife(ctx, out, W, ctx.zNear, ctx.zFar);
  yield* townLife(ctx, out, W, ctx.zNear, ctx.zFar);
  yield* lineside(ctx, out, W);
  yield* poles(ctx, out, W, ctx.zNear, ctx.zFar);
  yield* flowers(ctx, out, W, 8, ctx.zFar);
  yield* coastPines(ctx, out, W, 8, ctx.zFar);
  yield* coastGrass(ctx, out, W, 9, ctx.zFar);
  yield* streamTrees(ctx, out, W, 20, ctx.zFar, dz.matter || 0);
  yield* town(ctx, out, W, 26, ctx.zFar, {});
  yield* harbour(ctx, out, W, 20, ctx.zFar);
  out.limit = Infinity;
  const rest = out.left();
  yield* fillStrip(ctx, out, W, Math.round(rest * 0.06), 2.5, 4.2, (wx, d, rng) => jitter(C.ballast, rng, 0.25), 0, 0.12);
  yield* fillStrip(ctx, out, W, Math.round(rest * 0.05), 4.2, 6.2, (wx, d, rng) => jitter(C.cess, rng, 0.18), 0, 0.12);
  yield* fillSurface(ctx, out, W, { dNear: 6.2, power: 1.2, cover: 4.2, tuft: 30 });
}

function* near(ctx0, emit) {
  const [ctx, W] = local(ctx0);
  const out = makeOut(ctx, emit, { detailK: 1.15 });
  const dz = ctx.dials || {};
  const lo = ctx.zNear, hi = ctx.zFar;
  // the woods first: their crowns are what covers the hillsides and must never be cut short
  out.limit = ctx.count * 0.5;
  yield* crowns(ctx, out, W, lo, hi, { kd: 0.0062, min: CROWN_MIN, max: ctx.count * 0.4 });
  out.limit = Infinity;
  yield* terraceRisers(ctx, out, W, lo, hi);
  // the people and the birds next, before the limit on props
  yield* terraceLife(ctx, out, W, lo, hi);
  yield* birds(ctx, out, W, lo, hi);
  out.limit = Math.min(ctx.count * 0.9, out.n + ctx.count * 0.45);
  yield* teaHills(ctx, out, W, lo, hi);
  yield* shrines(ctx, out, W, lo, hi);
  yield* bridges(ctx, out, W, lo, hi);
  yield* streamWater(ctx, out, W, lo, hi);
  yield* bambooFoot(ctx, out, W, lo, hi);
  yield* streamTrees(ctx, out, W, lo, hi, dz.matter || 0);
  yield* farms(ctx, out, W, lo, hi);
  yield* hasa(ctx, out, W, lo, hi);
  yield* flowers(ctx, out, W, lo, hi);
  yield* seaTorii(ctx, out, W, lo, hi, dz.topology || 0);
  yield* harbour(ctx, out, W, lo, hi);
  yield* islets(ctx, out, W, lo, hi, dz.topology || 0);
  yield* shoreline(ctx, out, W, lo, hi);
  yield* coastPines(ctx, out, W, lo, hi);
  yield* coastGrass(ctx, out, W, lo, hi);
  yield* seaBoats(ctx, out, W, lo, hi);
  yield* town(ctx, out, W, lo, hi, { scale: 0 });
  yield* mist(ctx, out, W, lo, hi, 90);
  yield* fillSurface(ctx, out, W, { power: 1.5, cover: 3.2 });
}

function* mid(ctx0, emit) {
  const [ctx, W] = local(ctx0);
  const out = makeOut(ctx, emit, { detailK: 1.6, zMargin: 120 });
  const dz = ctx.dials || {};
  const lo = ctx.zNear, hi = ctx.zFar;
  out.limit = ctx.count * 0.6;
  yield* crowns(ctx, out, W, lo, hi, { kd: 0.016, min: 6.5, max: ctx.count * 0.5 });
  out.limit = Math.min(ctx.count * 0.85, out.n + ctx.count * 0.3);
  yield* teaHills(ctx, out, W, lo, hi);
  yield* shrines(ctx, out, W, lo, hi);
  yield* farms(ctx, out, W, lo, hi);
  yield* islets(ctx, out, W, lo, hi, dz.topology || 0);
  yield* seaBoats(ctx, out, W, lo, hi);
  yield* hamlets(ctx, out, W, lo, hi, dz.topology || 0);
  yield* town(ctx, out, W, lo, hi, { scale: dz.scale || 0 });
  yield* mist(ctx, out, W, lo, hi, 260);
  if ((dz.scale || 0) > 0) yield* giantTorii(ctx, out, W, lo, hi, dz.scale);
  if ((dz.topology || 0) > 0) yield* skyCarp(ctx, out, W, lo, hi, dz.topology);
  yield* fillSurface(ctx, out, W, { power: 1.2, cover: 3, maxR: 0.05 });
}

function* far(ctx0, emit) {
  const [ctx, W] = local(ctx0);
  const out = makeOut(ctx, emit, { zMargin: 600 });
  const dz = ctx.dials || {};
  out.limit = Infinity;
  const logic = dz.logic || 0;
  if (logic > 0) {
    for (const { i } of cellsAround(ctx, RCELL, 3000)) {
      const c = ringCone(W, i);
      if (!c) continue;
      const load = groupLoad(W, 'r:' + i, [c]);
      yield* drawCones(ctx, out, W, [c], Math.sqrt(load / (0.06 * ctx.count)), KIND.SURREAL);
    }
  }
  yield* fillFar(ctx, out, W);
}

// The one mountain, drawn in its own coordinates (its axis at x = 0, FUJI_D out) for the engine's
// backdrop mesh: the cone (and at level 1 its smaller twin) and its cloud.
const BD = { x0: -16000, length: 32000, zNear: 1500, zFar: 21000, pivot: FUJI_D };
function latticePoints(cones, delta) {
  let n = 0;
  for (const c of cones) {
    const { rho } = coneRows(c, delta);
    for (let k = 0; k < rho.length; k++) for (const sg of [1, -1]) {
      let th = sg * colStep(c, rho[k], 0, delta) * 0.5;
      while (Math.abs(th) < AM) { n++; th += sg * colStep(c, rho[k], th, delta); }
    }
  }
  return n;
}
function* backdrop(ctx0, emit) {
  const [ctx, W] = local(ctx0);
  ctx.flatBase = -1;                       // it stands on a level plain: the real one scrolls beneath it
  const out = makeOut(ctx, emit, { zMargin: 600 });
  out.limit = Infinity;
  const cones = fujiGroup(W, theFuji(W), (ctx.dials || {}).logic || 0);
  // the lattice spacing that spends this mesh's splats on the cones (points go as 1 / spacing^2)
  const delta = D0 * Math.sqrt(latticePoints(cones, D0) / (0.97 * ctx.count));
  yield* drawCones(ctx, out, W, cones, delta, KIND.ROCK);
  for (const c of cones) yield* fujiClouds(ctx, out, W, c);
}
// Where it stands in the window: a slow drift from side to side (at most a seventh of the train's
// own speed, and never out of view, whatever the window's shape) and a slow turn of up to 24
// degrees, as if the line were bending round the mountain. A new stretch of scenery starts it
// somewhere else.
function backdropPose(travelled, seed, tanHalfHfov = 0.83) {
  const a = ((seed >>> 4) % 6283) / 1000, b = ((seed >>> 13) % 6283) / 1000;
  const reach = Math.min(3400, 0.4 * FUJI_D * tanHalfHfov);
  return { x: reach * Math.sin(travelled / 26000 + a), yaw: 0.42 * Math.sin(travelled / 17000 + b) };
}

export const fujiBiome = {
  name: 'fuji',
  palette: PAL,
  terrain: TERRAIN,
  // a clear day: Fuji, 11 km out, keeps about half its contrast
  hazeDist: 16000,
  shares: { trackside: 0.13, near: 0.35, mid: 0.24, far: 0.17 },
  // the mountain itself: one mesh that stays with the journey
  backdrop: { share: 0.11, ...BD, generate: backdrop, pose: backdropPose },
  // Nothing answers the beat in unison but the lights: every tree, house, shrine and gate carries its
  // own grove group (see the header), tea rows and flowers their chorus groups, people and birds
  // flash, vehicles and boats are still.
  beatKinds: [KIND.LIGHT],
  sky: { clear: 0.55 },
  generators: { trackside, near, mid, far },
  // where a show should stand here: this scenery's own ground (events.js)
  ground: (wx, d, terrain) => world({ terrain }).H(wx, d),
  // does a show suit the country at wx? (events.js) Petals on the wind only where the cherries are in flower.
  suits: (show, style, wx, terrain) => style !== 'petals' || seasonAt(world({ terrain }), wx) === 0,
};

// ---------------------------------------------------------------------------------------------
// For scripts that inspect the layout, e.g.
//   const { _debug } = await import('./src/window/biomes/fuji.js');
//   _debug.layout('7', 0, 30000)   -> { sections, shrines, harbours, stations, temples, ... }
// Each entry has world x (wx); jump=<wx> in the previewer centres it.
// ---------------------------------------------------------------------------------------------
function at(seedStr) {
  const terrain = makeTerrain(hashString(String(seedStr)), TERRAIN);
  const W = world({ terrain });
  return { W, ctx: { terrain: W.terr, x0: 0, length: 1 } };
}
const KN = ['valley', 'terrace', 'coast', 'town'];
function layout(seedStr, x0, x1) {
  const { W } = at(seedStr);
  const r = (v) => Math.round(v);
  const sections = [];
  for (let s = Math.floor(x0 / SECL) - 1; s <= Math.floor(x1 / SECL) + 1; s++) sections.push({ s, kind: KN[kindOf(W, s)], wx0: r(bnd(W, s)), wx1: r(bnd(W, s + 1)), season: ['spring', 'summer', 'autumn'][seasonAt(W, (bnd(W, s) + bnd(W, s + 1)) / 2)] });
  const list = (cell, fn, map) => { const res = []; for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++) { const o = fn(W, i); if (o) res.push(map(o)); } return res; };
  return {
    sections,
    shrines: list(SHC, shrineSite, (s) => ({ wx: r(s.sx), d: r(s.d0), top: r(s.dTop) })),
    gaps: list(GAPC, gapSite, (g) => ({ wx: r(g.gx), bridge: g.bridge && wOf(W, g.gx, K.VALLEY) > 0.999 })).filter((g) => wOf(W, g.wx, K.VALLEY) > 0.5),
    harbours: list(SECL, harbourOf, (h) => ({ wx: r(h.hx), db: r(h.db) })),
    seaTorii: list(SECL, seaToriiOf, (t) => ({ wx: r(t.wx), d: r(t.d) })),
    stations: list(SECL, stationOf, (p) => ({ wx: r(p.x0), len: r(p.len) })),
    temples: list(SECL, templeOf, (t) => ({ wx: r(t.wx), d: r(t.d) })),
    crossings: list(CXCELL, crossingSite, (c) => ({ wx: r(c.wx) })),
    teaHills: list(THC, teaHill, (h) => ({ wx: r(h.wx), d: r(h.dc), H: r(h.Hh) })).filter((h) => wOf(W, h.wx, K.TERRACE) > 0.5),
    islets: list(ICELL, isletSite, (s) => ({ wx: r(s.wx), d: r(s.d), R: r(s.R), H: r(s.Hh), pines: s.pines })),
  };
}
export const _debug = { world, at, layout, heightAt, surface, secAt, kindOf, bnd, valleyFoot, shoreD, townBlock, coneHeight, groupLoad, coneRows };
