// "Pinewood": a northern line through spruce and pine forest, with lakes, bogs and clearings and
// mountains far off -- Scandinavia, the Highlands, the Rockies in spirit. Cool, quiet, deep.
//
// Structure (as downs.js): one pure layout of WORLD x and distance -- lakes, the forest field, bogs,
// clear-cuts, a forest road, a power-line corridor, settlements -- hashed from the world seed and
// queried through `surface()`. Every band fills its ground from it and places its props on it, so
// lake shores, forest edges and roads line up across chunks and across bands. Only the ground fill
// uses the chunk's own rng.
//
// A forest is mostly seen as a WALL at its edge. So the forest is drawn in two parts:
//   - a cheap dark "mass": every ground-fill sample that lands inside the forest emits one tall,
//     dark splat between the forest floor and the canopy top instead of a ground disc;
//   - full trees (spruce, Scots pine, birch) only along the edges that face the camera, plus
//     a cheap spire here and there inside, so the canopy line is serrated.
// On the beat only the individual trees out to 500 m swell, tree by tree (each kind split over a
// pair of beat groups, neighbours alternating: see "Trees on the beat"); the mass keeps still. The
// junipers on the open heath and the bog take the pair the spruces do not, the fireweed along the
// forest edges answers in chorus groups (heathPlan, fireweed), every cabin, church and shed on a group
// of its own (buildingOut), and the land, the pylons and the masts keep still (beatKinds).
//
// Wildlife (see "Wildlife" below): red deer in small groups (a group about every 500 m of line),
// moose (about every 3 km; one in five in the shallows of a lake, most on open ground), a wolf
// pack of three to six (about every 4 km), a brown bear, sometimes reared up or with cubs (every 7
// to 10 km), a fox by the line (every 4 to 5 km) and a sea eagle on a dead pine (every 5 to 9 km).
// They stand only where the train can see them, are drawn larger than life, and every splat of
// them brightens on the beat (MOVE.FLASH: never a swell). Birds of prey on the wing ("Birds of prey" below): about one every 5 to
// 7 km, always alone, never two within 2.5 km, against the sky over a lake, a bog, a clearing or the trees.
//
// Surreal dials (all 0 at level 0, so level 0 shows none of this):
//   scale     spruces of impossible height among the others; far mountains that keep going up
//   topology  floating islands of forest; a lake standing upright like a wall
//   logic     the same red cabin and jetty repeating along the line, each time slightly wrong
import { hashInts, hashString, makeRng, noise1, noise2, fbm2 } from '../rng.js';
import { makeTerrain } from '../terrain.js';
import {
  KIND, MOVE, makeOut, worldSeed, worldRng, worldHash, cellsAround, stick, blob, house, church,
  overheadLine, fence, lamp, floatingIsland, wires, jitter, mul3, mix3, shade, smooth, clamp, lerp,
  quatYaw, quatRoll, quatUpTo, quatXTo, quatMul, quatAxis, strut, norm3, Q_ID, SUN,
  flightCell, flyBody, flyWing, FLY_CELL, FLIGHT, grove, chorus, facetRock, swayStrut, swayBlob,
} from './kit.js';

const PAL = {
  ground: [0.12, 0.13, 0.08],     // dark forest floor: also the backdrop below the horizon
  foliage: [0.08, 0.14, 0.09],
  rock: [0.4, 0.4, 0.39],
  ballast: [0.4, 0.38, 0.35],
};

// Colours. Natural surfaces stay <= 0.8 per channel (kit.js caps them anyway).
const C = {
  floor: [0.12, 0.13, 0.075],        // needles and moss under the trees
  moss: [0.2, 0.25, 0.11],
  heather: [0.27, 0.2, 0.2],
  bilberry: [0.15, 0.22, 0.09],
  grass: [0.31, 0.32, 0.17],
  bogGrass: [0.47, 0.44, 0.3],
  bogMoss: [0.36, 0.35, 0.2],
  sphagnum: [0.42, 0.27, 0.2],
  peat: [0.16, 0.12, 0.08],
  pool: [0.13, 0.15, 0.17],
  gravel: [0.47, 0.44, 0.38],
  clearcut: [0.33, 0.28, 0.18],
  spruce: [0.07, 0.13, 0.085],
  spruceTip: [0.15, 0.24, 0.12],
  larch: [0.1, 0.16, 0.075],          // a larch among the spruces: a lighter, yellower green
  larchTip: [0.21, 0.28, 0.12],
  pineCrown: [0.085, 0.14, 0.09],
  pineBark: [0.44, 0.28, 0.18],
  barkGrey: [0.24, 0.2, 0.16],
  birchBark: [0.7, 0.69, 0.64],
  birchLeaf: [0.2, 0.28, 0.11],
  mass: [0.05, 0.085, 0.06],
  rock: [0.4, 0.4, 0.39],
  rockDark: [0.24, 0.24, 0.24],
  snow: [0.74, 0.77, 0.8],
  waterSky: [0.5, 0.56, 0.61],
  waterDeep: [0.33, 0.39, 0.44],
  waterRefl: [0.12, 0.16, 0.15],
  waterStreak: [0.64, 0.68, 0.71],
  mist: [0.72, 0.75, 0.77],
};

const TERRAIN = { roll: 22, rollScale: 380, rise: 0.035, hills: 280, hillScale: 2200, mountains: 2200, mountainScale: 8000 };

// Surface types
const T = { GROUND: 0, FOREST: 1, WATER: 2, BOG: 3, ROAD: 4, OPEN: 5, CLEARCUT: 6, YARD: 7, RIPRAP: 8 };

// ---------------------------------------------------------------------------------------------
// World layout (pure functions of world x and distance; cached per world seed)
// ---------------------------------------------------------------------------------------------
const worlds = new Map();
function world(ctx) {
  const ws = worldSeed(ctx);
  let W = worlds.get(ws);
  if (W) return W;
  W = { ws, H: (wx, d) => ctx.terrain.height(wx, d), lakes: [new Map(), new Map()], sites: new Map(), cuts: new Map(), lines: new Map(), wild: new Map() };
  worlds.set(ws, W);
  if (worlds.size > 6) worlds.delete(worlds.keys().next().value);
  return W;
}

// Lakes come in two families: near lakes (shore 16..240 m out) and mid lakes (300..2400 m).
// A lake is an irregular envelope (an ellipse with a noisy rim) and a constant water level; water
// lies where the terrain inside the envelope is below that level, so the shoreline follows the
// terrain's own contour and is continuous. The level is picked from the heights round the rim so
// most of the rim stands above it; a lake whose basin would hold too little water is dropped.
// Just outside the envelope, ground lower than the water is raised to it (a low dam of shore),
// so there is never a step at the rim.
const LAKE_FAMS = [
  { cell: 650, salt: 11, dMin: 14, dMax: 300, maxLevel: 0.6, p: 0.35 },
  { cell: 2200, salt: 12, dMin: 280, dMax: 1800, maxLevel: 2.2, p: 0.6 },
];
function shoreK(lk, ux, uy) { return 0.8 + 0.38 * noise2(ux * 1.7 + 5, uy * 1.7 + 5, lk.salt); }
function makeLake(W, f, i) {
  const F = LAKE_FAMS[f];
  const r = makeRng(hashInts(W.ws, 300 + F.salt, i));
  const rich = noise1(i * F.cell / 6000, W.ws + F.salt);
  if (r() > F.p + 0.6 * rich) return null;
  const ext = (f === 0 ? 90 + 260 * r() : 300 + 800 * r());
  const rx = Math.min(F.cell * 0.7, (f === 0 ? 90 : 350) + ext * (0.5 + 0.9 * r()));
  const rd = ext / 2;
  // try a few spots in the cell and keep the lowest-lying one (relative to the general rise)
  let cx = 0, dc = 0, best = Infinity;
  for (let k = 0; k < 10; k++) {
    const tx = (i + 0.3 + 0.4 * r()) * F.cell, tn = F.dMin + (F.dMax - F.dMin) * Math.pow(r(), 1.5), td = tn + rd;
    const h = W.H(tx, td) + W.H(tx - rx * 0.4, td) + W.H(tx + rx * 0.4, td);
    if (h < best) { best = h; cx = tx; dc = td; }
  }
  const lk = { f, i, cx, dc, rx, rd, salt: hashInts(W.ws, 301, f, i) & 0xffff, cabin: r(), cabinU: r(), bankH: 0 };
  const hs = [];
  for (let k = 0; k < 40; k++) {
    const a = (k / 40) * Math.PI * 2, ux = Math.cos(a), uy = Math.sin(a), s = shoreK(lk, ux, uy);
    hs.push(W.H(cx + ux * rx * s, dc + uy * rd * s));
  }
  hs.sort((a, b) => a - b);
  const inner = [];
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) inner.push(W.H(cx + a * rx * 0.3, dc + b * rd * 0.3));
  let level = null;
  for (const q of [0.25, 0.4, 0.55]) {
    const lv = hs[Math.floor(q * hs.length)];
    if (inner.filter((h) => h < lv).length >= 7) { level = lv; break; }
  }
  if (level == null || level > F.maxLevel) return null;
  lk.level = level - 0.15;
  // how high the far shore stands above the water (for the reflection band)
  let far = 0;
  for (let k = -2; k <= 2; k++) far += W.H(cx + k * rx * 0.25, dc + rd * 1.05) - lk.level;
  lk.bankH = clamp(far / 5, 0, 60);
  return lk;
}
function lakeIn(W, f, i) {
  const m = W.lakes[f];
  if (m.has(i)) return m.get(i);
  const lk = makeLake(W, f, i);
  if (m.size > 4000) m.clear();
  m.set(i, lk);
  return lk;
}
// Position of (wx, d) relative to a lake envelope: < 1 inside, 1 at the rim.
function lakeR(lk, wx, d) {
  const ux = (wx - lk.cx) / lk.rx, uy = (d - lk.dc) / lk.rd;
  const rr = Math.hypot(ux, uy);
  if (rr > 1.7) return rr;
  return rr / shoreK(lk, ux / (rr || 1), uy / (rr || 1));
}
// Every lake whose envelope (with margin) may cover world x.
function lakesNear(W, wx) {
  const res = [];
  for (let f = 0; f < 2; f++) {
    const c = LAKE_FAMS[f].cell, i0 = Math.floor(wx / c);
    for (let i = i0 - 1; i <= i0 + 1; i++) {
      const lk = lakeIn(W, f, i);
      if (lk && Math.abs(wx - lk.cx) < lk.rx * 1.6) res.push(lk);
    }
  }
  return res;
}
// The lake whose water lies at a point, or null; LAKE_Y is left at the ground's height there with
// any lake's shore raised to its water at the rim. Where two lakes overlap the higher water wins,
// and a lower lake inside a higher one's raised shore is filled in by it. (The first lake found
// used to win: a near lake 7 m below a mid lake that reached over it left a wall of that height
// between the two waters, facing the window, with no face: a pale hole in the land the shape of a
// pond, the backdrop showing through.)
let LAKE_Y = 0;
function lakeAt(W, wx, d, h) {
  let wl = null, y = h;
  for (const lk of lakesNear(W, wx)) {
    if (Math.abs(d - lk.dc) > lk.rd * 1.6 || h > lk.level + 0.4) continue;
    const rr = lakeR(lk, wx, d);
    if (rr < 1) { if (h < lk.level && (!wl || lk.level > wl.level)) wl = lk; }
    else if (rr < 1.3) y = Math.max(y, lerp(lk.level + 0.3, h, (rr - 1) / 0.3));
  }
  LAKE_Y = y;
  return wl && wl.level >= y ? wl : null;
}
// The lake at a point (water there), or null.
function waterAt(W, wx, d, h = W.H(wx, d)) { return lakeAt(W, wx, d, h); }

// The forest field: 0..1, forest where it is above 0.5. Open stretches clear the foreground so the
// view opens across bogs, clearings and lakes; the far ground is forest almost everywhere.
function forestVal(W, wx, d) {
  const base = fbm2(wx / 560, d / 430, W.ws + 401, 3);
  const open = noise1(wx / 900, W.ws + 402);   // (900 m: it was 1300, and the longest open or shut-in runs lasted 2.5 to 3 km)
  const clear = smooth(0.3, 0.62, open) * smooth(420, 60, d);
  // the railway's own cleared strip: forest starts 16..26 m out
  return base + 0.16 - 0.42 * clear + 0.08 * smooth(600, 2500, d) - 0.6 * smooth(34, 18, d + 10 * noise1(wx / 60, W.ws + 400));
}
// Tree height (canopy top above the ground) of the forest at a point.
function canopyH(W, wx, d) { return 15 + 9 * noise2(wx / 260, d / 260, W.ws + 403); }
// Mix of species: 0 all spruce .. 1 all pine (pine on dry high ground and in stretches).
function pineMix(W, wx, d) { return smooth(0.35, 0.75, noise2(wx / 900, d / 700, W.ws + 404)); }

// Bogs: open, pale and flat, in hollows.
function bogVal(W, wx, d) { return noise2(wx / 640, d / 380, W.ws + 405); }

// A gravel forest road wandering roughly parallel to the line, in stretches.
function roadD(W, wx) { return 45 + 70 * noise1(wx / 800, W.ws + 406) + 40 * noise1(wx / 2900, W.ws + 407); }
function roadOn(W, wx) { return noise1(wx / 2400, W.ws + 408) > 0.5; }

// A transmission line: at most one per 3600 m world cell, a straight line running away from the
// track at an angle, with a 34 m corridor cut through the forest and pylons every 320 m.
const PCELL = 3600;
function powerLine(W, i) {
  if (W.lines.has(i)) return W.lines.get(i);
  const r = makeRng(hashInts(W.ws, 409, i));
  let L = null;
  if (r() < 0.45) L = { i, wx0: (i + 0.2 + 0.6 * r()) * PCELL, slope: (r() < 0.5 ? -1 : 1) * (0.25 + 0.6 * r()), seed: hashInts(W.ws, 410, i) };
  W.lines.set(i, L);
  return L;
}
function linesNear(W, wx, dMax) {
  const res = [], i0 = Math.floor(wx / PCELL), k = Math.ceil(dMax * 0.9 / PCELL) + 1;
  for (let i = i0 - k; i <= i0 + k; i++) { const L = powerLine(W, i); if (L) res.push(L); }
  return res;
}
// Distance (in x) from a point to the power line's centre line.
function lineOff(L, wx, d) { return (wx - (L.wx0 + L.slope * d)) / Math.sqrt(1 + L.slope * L.slope); }

// Clear-cuts: straight-edged felled patches in 380 m world cells (rare near the line).
const CCELL = 380;
function clearcut(W, gx, gd) {
  const key = gx * 100003 + gd;
  if (W.cuts.has(key)) return W.cuts.get(key);
  const r = makeRng(hashInts(W.ws, 411, gx, gd));
  let c = null;
  if (r() < 0.09 && gd >= 1) c = { x0: (gx + 0.1 * r()) * CCELL, x1: (gx + 0.6 + 0.35 * r()) * CCELL, d0: (gd + 0.1 * r()) * CCELL, d1: (gd + 0.55 + 0.4 * r()) * CCELL, age: r() };
  if (W.cuts.size > 20000) W.cuts.clear();
  W.cuts.set(key, c);
  return c;
}
function inClearcut(W, wx, d) {
  const c = clearcut(W, Math.floor(wx / CCELL), Math.floor(d / CCELL));
  return !!c && wx > c.x0 && wx < c.x1 && d > c.d0 && d < c.d1 ? c : null;
}

// Settlements: a rare village (church, houses) or sawmill in the mid distance, and lake cabins.
const SCELL = 5200;
function site(W, i) {
  if (W.sites.has(i)) return W.sites.get(i);
  const r = makeRng(hashInts(W.ws, 412, i));
  let s = null;
  if (r() < 0.4) {
    const cx = (i + 0.2 + 0.6 * r()) * SCELL, dc = 380 + 1300 * Math.pow(r(), 1.3);
    if (W.H(cx, dc) < 0.06 * dc + 40) s = { i, cx, dc, R: 90 + 0.06 * dc, mill: r() < 0.4, seed: hashInts(W.ws, 413, i) };
  }
  if (W.sites.size > 30000) W.sites.clear();
  W.sites.set(i, s);
  return s;
}
function siteAt(W, wx, d) {
  const i0 = Math.floor(wx / SCELL);
  for (let i = i0 - 1; i <= i0 + 1; i++) {
    const s = site(W, i);
    if (s && Math.abs(wx - s.cx) < s.R * 1.6 && Math.abs(d - s.dc) < s.R) return s;
  }
  return null;
}

// What covers the ground at a world point, and how high it is. One call per fill sample, so it
// checks the cheap things first.  Returns a reused object { t, y, h, lake, f }.
const SURF = { t: 0, y: 0, h: 0, lake: null, f: 0 };
function surface(W, wx, d, h = W.H(wx, d)) {
  const s = SURF;
  s.h = h; s.y = h; s.lake = null; s.f = 0;
  // water, or the shore raised to the water at the rim
  const lk = lakeAt(W, wx, d, h);
  s.y = LAKE_Y;
  if (lk) {
    // the railway's embankment holds the water back: a stone bank up to 10 m from the track
    if (d < 10) { s.t = T.RIPRAP; s.y = lerp(h, lk.level + 0.3, smooth(5.4, 8.5, d)); return s; }
    s.t = T.WATER; s.y = lk.level; s.lake = lk; return s;
  }
  if (d < 8.5) s.y = lerp(h, s.y, smooth(5.4, 8.5, d));      // meet the railway's own cess
  if (d < 7) { s.t = T.GROUND; return s; }
  if (d < 400 && roadOn(W, wx) && Math.abs(d - roadD(W, wx)) < 2.6) { s.t = T.ROAD; return s; }
  if (d > 300 && d < 2600 && siteAt(W, wx, d)) { s.t = T.YARD; return s; }
  const f = forestVal(W, wx, d);
  s.f = f;
  if (d > 25) for (const L of linesNear(W, wx, d)) if (Math.abs(lineOff(L, wx, d)) < 17) { s.t = T.OPEN; return s; }
  if (d < 2500 && bogVal(W, wx, d) > 0.77) { s.t = T.BOG; return s; }
  if (f > 0.5) {
    if (d > 200 && inClearcut(W, wx, d)) { s.t = T.CLEARCUT; return s; }
    if (d < 400 && roadOn(W, wx) && Math.abs(d - roadD(W, wx)) < 7) { s.t = T.OPEN; return s; }
    s.t = T.FOREST; return s;
  }
  s.t = T.OPEN;
  return s;
}
// Ground height props should stand on (the water level on a lake).
function surfY(W, wx, d) { return surface(W, wx, d).y; }
function isForest(W, wx, d) { return surface(W, wx, d).t === T.FOREST; }

// ---------------------------------------------------------------------------------------------
// Colours of the surfaces
// ---------------------------------------------------------------------------------------------
function waterColor(W, lk, wx, d, rng) {
  const hc = 2.6 - lk.level;
  // far shore at this x (the envelope's far rim)
  const u = (wx - lk.cx) / lk.rx;
  const dFar = lk.dc + lk.rd * Math.sqrt(Math.max(0, 1 - u * u)) * 0.95;
  // the reflected ray from here meets the far shore at height hRef above the water: below the
  // tree tops it shows the dark forest, above it the sky
  const hRef = hc * Math.max(0, dFar - d) / d;
  // (the reflection is drawn shorter than a mirror would make it: a breath of wind on the water
  // breaks up its lower part, and the lake reads lighter than the forest)
  const wall = (lk.bankH + canopyH(W, wx, dFar)) * 0.45 + 2 * (noise1(wx / 7, lk.salt) - 0.5);
  const refl = smooth(wall + 1.5, wall - 1.5, hRef) * smooth(lk.dc - lk.rd * 1.2, lk.dc, dFar);
  // sky reflection: paler toward grazing angles (far), deeper blue-grey looking down (near)
  const graze = smooth(0.12, 0.01, hc / d);
  let c = mix3(C.waterDeep, C.waterSky, graze);
  c = mix3(c, C.waterRefl, refl * 0.85);
  // a few pale horizontal streaks: wind lanes, long in x. (One lane ran 90 m unbroken, and a near
  // lake's water is seen 15 to 60 m out: a pale line as straight as a wire the width of the frame.
  // Lanes are 35 m now and broken along their length, and fade in toward the line.)
  const st = noise2(wx / 35, d / (1.2 + 0.012 * d), lk.salt + 7) * (0.72 + 0.28 * noise1(wx / 6, lk.salt + 8));
  c = mix3(c, C.waterStreak, smooth(0.62, 0.78, st) * (1 - 0.6 * refl) * 0.7 * smooth(9, 30, d));
  // ripple: short flecks of lighter and darker water within 400 m, so a lake is not a flat slab
  if (d < 400) c = mul3(c, 1 + (0.2 * noise2(wx / 4.5, d / (0.5 + 0.01 * d), lk.salt + 9) - 0.1) * smooth(400, 150, d));
  return jitter(c, rng, 0.025);
}

function groundColor(W, s, wx, d, rng) {
  let c;
  const m = noise2(wx / 9, d / 9, W.ws + 31);
  switch (s.t) {
    case T.FOREST: c = mix3(C.floor, C.moss, m * 0.5); break;
    case T.ROAD: c = C.gravel; break;
    case T.RIPRAP: c = mix3(C.rock, C.rockDark, m); break;
    case T.YARD: c = mix3(C.grass, C.gravel, m * 0.6); break;
    case T.CLEARCUT: c = mix3(C.clearcut, C.heather, m * 0.5); break;
    case T.BOG: {
      const pool = noise2(wx / 14, d / 9, W.ws + 33);
      // pools: dark peat water that reflects the sky at a glance
      if (pool > 0.68 && d < 1200) return jitter(mix3(C.pool, C.waterSky, smooth(0.08, 0.01, 2.6 / d) * 0.8), rng, 0.05);
      c = mix3(C.bogGrass, C.bogMoss, m);
      c = mix3(c, C.sphagnum, smooth(0.6, 0.8, noise2(wx / 11, d / 7, W.ws + 36)) * 0.6);
      c = mix3(c, C.peat, smooth(0.55, 0.68, pool) * 0.6);
      break;
    }
    default: {
      // open ground: heather, bilberry and grass in patches; mossier toward the forest edge
      const a = clamp(noise2(wx / 23, d / 17, W.ws + 34) + 0.5 * (noise2(wx / 3.1, d / 2.3, W.ws + 35) - 0.5), 0, 1);
      c = a < 0.4 ? mix3(C.heather, C.bilberry, a / 0.4) : mix3(C.bilberry, C.grass, (a - 0.4) / 0.6);
      c = mix3(c, C.floor, smooth(0.35, 0.5, s.f) * 0.5);
    }
  }
  return jitter(mul3(c, 0.85 + 0.3 * m), rng, 0.08);
}

// ---------------------------------------------------------------------------------------------
// The surface fill: ground, water and forest mass in one pass, one splat per sample, so the band
// is always covered and the count comes out exactly at ctx.count.
//   opts: n, dNear, dFar, power, cover, minR, maxR, mass (draw the forest mass), massFrom (only this
//   far inside the forest), shadeK, colorHook(s, wx, d, c) -> c
// ---------------------------------------------------------------------------------------------
// Trees on the beat, tree by tree (MOVE.GROVE through kit grove(g)): every splat of a tree, trunk
// and crown, carries that tree's one group, and on each beat the shader swells and raises the
// groups g with fract(g / 4 + beat * 0.382) <= 0.4. Two groups two apart are never on together,
// and one of such a pair is on four beats in five, so each kind owns a PAIR and its trees are split
// between the two halves of it: a stand of one kind (which is what a pine forest mostly is) then
// shows swollen trees beside trees that are not, on every beat, where a whole wall of one kind
// swelling together showed almost nothing.
//   pair 1 (groups 1 and 3): Norway spruce, young and grown;
//   pair 0 (groups 0 and 2): Scots pine, birch and larch, the kinds that stand among the spruces
//     (larch about one in five of the grown spruce-shaped trees, birch at the spruce forest's
//     edge), so a mixed stand mixes the two pairs as well.
// Which half a tree takes (its `side`, 0 or 1) is a matter of its place on the world grid it was
// planted on, a checkerboard of grid cells: the same tree in every chunk and band, and the trees
// next to each other in a row, and one row behind the next, alternate. The undergrowth tree at the
// foot of an edge tree takes the other side from the tree it stands under.
// Only individual trees in the near and middle distance answer the beat: trees beyond GROVE_FAR
// are MOVE.STILL, and so is ALL of the forest mass (the fill's tall dark splats inside the forest,
// drawn as one surface: the treeline, and the depth of a dense forest behind its first trees). The
// owner found a distant treeline moving on the beat distracting, and a mass swelling as one lump
// reads as nothing; the forest's front ranks are real trees (forestPlan), with crowns at eye level.
// The sea eagle's dead pine (part of the animal) and the dreamlike level's trees stay as they were.
const GROVE_FAR = 500;            // metres from the track: trees further off than this keep still
const PAIR_OF = new Map();        // filled in below the tree functions: spruce 1; scotsPine, birch 0 (larch 0: see forestTree)
const groveFor = (fn, side, larch = false) => (larch ? 0 : PAIR_OF.get(fn)) + 2 * (side & 1);
// a tree's side from its world grid cell (gx along the line, gk out from it)
const sideOf = (gx, gk) => (gx + gk) & 1;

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
  const A = Math.abs(a1) < 1e-6 ? 0 : Math.pow(dn, a1), B = Math.abs(a1) < 1e-6 ? 0 : Math.pow(df, a1);
  const Z = Math.abs(a1) < 1e-6 ? Math.log(df / dn) : (B - A) / a1;
  const sample = (u) => (Math.abs(a1) < 1e-6 ? dn * Math.pow(df / dn, u) : Math.pow(A + u * (B - A), 1 / a1));
  const massFrom = opts.massFrom || 0;
  for (let i = 0; i < n; i++) {
    const d = sample((i + rng()) / n);
    const x = rng() * L, wx = ctx.x0 + x;
    const dens = (n * Math.pow(d, -p) / Z) / L;
    const r = clamp(Math.sqrt(cover / (Math.PI * dens)), minR * d, maxR * d);
    const s = surface(W, wx, d);
    const u = rng(), ax = 0.8 + 0.5 * rng();
    if (s.t === T.WATER) {
      const c = waterColor(W, s.lake, wx, d, rng);
      // water: flat, long in x so the streaks and the reflection edge read as horizontal
      out(x, s.y, -d, r * 1.4 * ax, r * 0.05, r * 0.7, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.GROUND);
    } else if (s.t === T.FOREST && opts.mass && (massFrom <= 0 || isForest(W, wx, d - massFrom))) {
      // forest mass: a dark splat somewhere between the floor and the canopy top; the higher it
      // sits the lighter (sunlit tops), and the top ones are narrow spires
      const H = canopyH(W, wx, d);
      const v = Math.pow(u, 0.6);
      let c = mul3(C.mass, 0.75 + 0.9 * v * v);
      c = mix3(c, mix3(C.spruce, C.pineCrown, pineMix(W, wx, d)), 0.4 * v);
      c = jitter(c, rng, 0.18);
      if (opts.colorHook) c = opts.colorHook(s, wx, d, c, true);
      // The forest as a mass keeps still, near and far: a treeline rippling on the beat drew the eye
      // from the trees in front of it, and a mass swelling as one lump shows nothing.
      const gm = MOVE.STILL;
      if (v > 0.82) out(x, s.y + H * (0.72 + 0.2 * v), -d, r * 0.55 * ax, H * 0.17, r * 0.55, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.TREE, gm);
      else out(x, s.y + H * (0.12 + 0.7 * v), -d, r * 1.1 * ax, Math.max(r * 0.8, H * 0.2 * (1 - 0.4 * v)), r * 1.1, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.TREE, gm);
    } else {
      let c = groundColor(W, s, wx, d, rng);
      if (opts.colorHook) c = opts.colorHook(s, wx, d, c, false);
      // cheap slope shading from the height difference toward the camera
      const e = Math.max(0.6, r);
      const hz = (W.H(wx, d + e) - s.h) / e;
      c = mul3(c, clamp(0.9 + 0.5 * hz * (opts.shadeK || 1), 0.55, 1.25));
      // close to the line the open ground is a rough cover of tufts rather than a floor
      const tuft = opts.tuft && d < opts.tuft && s.t !== T.ROAD ? 1 - d / opts.tuft : 0;
      out(x, s.y + 0.02 + tuft * r * 0.5 * u, -d, r * ax, r * (0.15 + 0.35 * tuft), r * (1.8 - ax), c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.GROUND);
    }
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// Trees (kit candidates). All three share the kit's shape: function* (ctx, out, x, d, opts) with
// opts { height, width, y (base height; default the terrain), n (splats), rng, kind, color }.
// With n <= 4 each draws a cheap distant version, so forests of thousands stay in budget.
// ---------------------------------------------------------------------------------------------

// How many splats a tree of height H and width W at distance d deserves at this budget.
export function coniferSplats(out, d, H, W) {
  const r = Math.max(0.03, 0.0032 * d * out.detailK / Math.sqrt(out.density)) * 1.25;
  return clamp(Math.round((H * W * 0.55) / (r * r * 1.5)), 1, 650 * Math.min(2, out.density));
}
// Turns a splat's y axis onto its x axis: quatMul(quatXTo(v), Q_YX) lays the splat's y axis along v.
const Q_YX = quatRoll(-Math.PI / 2);
const baseY = (ctx, x, d, opts) => (opts.y != null ? opts.y : ctx.terrain.height(ctx.x0 + x, d) - 0.15);

// Norway spruce: a narrow, tapering spire built from many small elongated splats that hang down
// and outward from the trunk in drooping, slightly irregular tiers; dark inside, lighter at the tips
// and on the sunlit side; the trunk shows only near the ground. A dark core keeps the sky from
// showing through the crown.
export function* spruce(ctx, out, x, d, opts = {}) {
  const rng = opts.rng || ctx.rng;
  const H = opts.height || 16, W = opts.width || H * (0.24 + 0.08 * rng());
  const y0 = baseY(ctx, x, d, opts);
  const kind = opts.kind != null ? opts.kind : KIND.TREE;
  const col = opts.color || C.spruce, tip = opts.tip || C.spruceTip;
  const n = Math.max(1, Math.round(opts.n || coniferSplats(out, d, H, W)));
  const lean = (rng() - 0.5) * 0.03;
  if (n <= 4) {
    // far: one to four stacked splats making a dark cone with a lighter, sunlit tip
    const parts = [[0.3, 0.24, 0.19, 0.85], [0.62, 0.13, 0.15, 1], [0.86, 0.05, 0.08, 1.25], [0.1, 0.2, 0.09, 0.7]];
    for (let k = 0; k < Math.min(n, 4); k++) {
      const [fy, fw, fh, b] = n === 1 ? [0.42, 0.21, 0.36, 1] : parts[k];
      const c = jitter(mul3(mix3(col, tip, (b - 0.7) * 0.6), b), rng, 0.1);
      out(x + lean * H * fy, y0 + H * fy, -d, W * fw, H * fh, W * fw, c[0], c[1], c[2], 1, 0, 0, 0, 1, kind);
    }
    return;
  }
  const cb = H * (0.03 + 0.1 * rng());           // lowest branches: spruce skirts nearly to the ground
  const span = H - cb;
  const T = clamp(Math.round(Math.sqrt(n) * 0.8), 3, Math.max(3, Math.round(span / 0.55)));
  const tierJ = [], tierS = [];
  for (let k = 0; k < T; k++) { tierJ.push(0.8 + 0.4 * rng()); tierS.push(0.85 + 0.3 * rng()); }
  const s0 = Math.sqrt((H * W * 0.5) / n);       // typical splat size
  // trunk, seen only below the skirt
  const trunkN = n >= 30 ? Math.max(2, Math.round(n * 0.025)) : 0;
  if (trunkN) {
    const tr = Math.max(0.06, H * 0.012, 0.0005 * d), th = cb + H * 0.12;
    for (let i = 0; i < trunkN; i++) {
      const t = (i + 0.5) / trunkN * th;
      const c = mul3(C.barkGrey, 0.7 + 0.3 * t / th);
      out(x + lean * t, y0 + t, -d, tr, th / trunkN * 0.65, tr, c[0], c[1], c[2], 1, 0, 0, 0, 1, kind);
    }
  }
  // dark core
  const coreN = Math.max(1, Math.round(n * (n < 120 ? 0.14 : 0.08)));   // more core when the branches are few
  for (let i = 0; i < coreN; i++) {
    const t = 1 - Math.sqrt(rng());
    const R = W * 0.5 * (1 - t);
    const c = jitter(mul3(col, 0.45), rng, 0.1);
    const ss = Math.max(s0 * 1.4, R * 0.45);
    out(x + lean * span * t, y0 + cb + span * t * 0.95, -(d - R * 0.15), ss, Math.max(ss, span / T * 0.6), ss * 0.8, c[0], c[1], c[2], 1, 0, 0, 0, 1, kind);
  }
  // the branches
  const bn = n - trunkN - coreN - 2;
  const tierH = span / T;
  for (let i = 0; i < bn; i++) {
    const tt = 1 - Math.sqrt(rng());                 // more splats low down, where the crown is wide
    const k = Math.min(T - 1, Math.floor(tt * T));
    const tTop = (k + 1) / T;
    const yk = y0 + cb + span * Math.min(0.97, tTop);
    const Rk = W * 0.5 * Math.pow(1 - (k + 0.35) / T, 0.95) * tierJ[k] + 0.1;
    let a = rng() * Math.PI * 2;
    if (Math.sin(a) < -0.2 && rng() < 0.65) a = -a;   // most splats on the camera side
    const ca = Math.cos(a), sa = Math.sin(a);
    const f = 0.3 + 0.7 * Math.pow(rng(), 0.55);    // 0 trunk .. 1 branch tip
    const rr = Rk * f;
    const droop = 0.3 + 0.55 * (1 - tTop) + 0.25 * rng();
    const by = yk - droop * rr - tierH * 0.25 * rng();
    // (the branch's length is its splat's y axis, turned out along the branch: a swell on the beat
    // lifts each splat by a share of its y size, so the tiers lift visibly instead of by a hair)
    const q = quatMul(quatXTo(ca, -droop, sa), Q_YX);
    const len = Math.min(Rk * 0.55, Math.max(s0 * 1.5, rr * 0.4));
    const th = Math.max(s0 * (n < 120 ? 0.62 : 0.45), len * 0.28);   // few splats: fatter, so the tiers still close up
    const lit = Math.max(0, ca * SUN[0] + 0.45 * SUN[1] + sa * SUN[2]);
    let c = mix3(col, tip, f * f * (0.45 + 0.55 * lit));
    c = mul3(c, (0.4 + 0.7 * f) * (0.72 + 0.5 * lit) * tierS[k]);
    c = jitter(c, rng, 0.1);
    out(x + lean * (by - y0) + ca * rr, by, -(d - sa * rr), th, len, th * 0.85, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], kind);
    if (out.due()) yield;
  }
  // the leader at the very top
  const lc = mul3(tip, 0.9);
  for (let i = 0; i < 2; i++) out(x + lean * H, y0 + H - tierH * (0.3 + i * 0.6), -d, Math.max(0.05, s0 * 0.35), tierH * 0.45, Math.max(0.05, s0 * 0.35), lc[0], lc[1], lc[2], 1, 0, 0, 0, 1, kind);
  if (out.due()) yield;
}

// Scots pine: a tall bare trunk, grey-brown at the foot and orange-brown higher up, carrying a
// flat-topped crown of a few dark, flattened clumps high up. Pines lean and kink a little.
export function* scotsPine(ctx, out, x, d, opts = {}) {
  const rng = opts.rng || ctx.rng;
  const H = opts.height || 18, Wc = opts.width || H * (0.28 + 0.12 * rng());
  const y0 = baseY(ctx, x, d, opts);
  const kind = opts.kind != null ? opts.kind : KIND.TREE;
  const col = opts.color || C.pineCrown;
  const n = Math.max(1, Math.round(opts.n || coniferSplats(out, d, H, Wc * 0.8)));
  // crown base: high on a forest pine, low on a young or stunted one out on the bog
  // (and on a pine at the forest's edge close to the line, which keeps its lower boughs in the light,
  // so the window sees its crown and not a bare trunk)
  const cb = H * (H < 9 || opts.open ? 0.15 + 0.2 * rng() : opts.edge ? 0.2 + 0.14 * rng() : 0.5 + 0.14 * rng());
  const lx = (rng() - 0.5) * 0.06, lx2 = (rng() - 0.5) * 0.08;   // lean, and a kink higher up
  const tx = (t) => x + lx * t + (t > cb * 0.6 ? lx2 * (t - cb * 0.6) : 0);
  const tr = Math.max(0.05, H * 0.011, 0.0005 * d);   // trunks never thinner than the GPU can draw
  if (n <= 4) {
    const c = shade(col, 0, 1, 0.3, 0.6, 0.5);
    if (n >= 2) out(tx(cb * 0.5), y0 + cb * 0.5, -d, Math.max(tr, 0.02 * d * 0 + tr), cb * 0.45, tr, C.pineBark[0] * 0.7, C.pineBark[1] * 0.7, C.pineBark[2] * 0.7, 1, 0, 0, 0, 1, kind);
    out(tx(cb), y0 + cb + (H - cb) * 0.55, -d, Wc * 0.36, (H - cb) * 0.28, Wc * 0.3, c[0], c[1], c[2], 1, 0, 0, 0, 1, kind);
    if (n >= 3) out(tx(cb) + (rng() - 0.5) * Wc * 0.4, y0 + cb + (H - cb) * 0.25, -d, Wc * 0.2, (H - cb) * 0.16, Wc * 0.2, c[0] * 0.8, c[1] * 0.8, c[2] * 0.8, 1, 0, 0, 0, 1, kind);
    return;
  }
  // trunk
  const trunkN = clamp(Math.round(n * 0.14), 3, 60);
  const th = cb + (H - cb) * 0.5;
  for (let i = 0; i < trunkN; i++) {
    const t = (i + 0.5) / trunkN * th, f = t / th;
    let c = mix3(C.barkGrey, C.pineBark, smooth(0.3, 0.7, f));
    c = mul3(c, 0.7 + 0.3 * f);
    const r = tr * (1.15 - 0.5 * f);
    out(tx(t), y0 + t, -d, r, th / trunkN * 0.7, r, c[0], c[1], c[2], 1, 0, 0, 0, 1, kind);
    // the sunlit (left) side of the bark is brighter
    if (n > 60 && i % 2 === 0) out(tx(t) - r * 0.45, y0 + t, -(d - r * 0.3), r * 0.5, th / trunkN * 0.7, r * 0.5, c[0] * 1.25, c[1] * 1.2, c[2] * 1.1, 1, 0, 0, 0, 1, kind);
  }
  // crown: flattened clumps spread across the top, each lit on top and dark underneath
  // Clumps get at least about six splats each: a small budget makes fewer, bigger clumps that still
  // touch, instead of a scatter of single splats round the crown.
  const crownN = n - trunkN;
  const Knom = 6 + Math.floor(rng() * 4);
  const K = clamp(Math.min(Knom, Math.floor(crownN / 6)), 1, Knom);
  const grow = Math.sqrt(Knom / K);
  const ctop = tx(H);
  for (let k = 0; k < K; k++) {
    // clumps fill a crown that is widest near its flat top and narrows downward, overlapping
    const vf = K === 1 ? 0.6 : k === 0 ? 0.92 : Math.pow(rng(), 0.6);
    const hw = Wc * 0.5 * (0.45 + 0.55 * vf);
    const cxk = ctop + (rng() * 2 - 1) * hw * 0.8;
    const cyk = y0 + cb + (H - cb) * (0.12 + 0.72 * vf);
    const cdk = d + (rng() - 0.5) * hw * 0.8;
    const rx = Math.min(Wc * 0.5, Wc * (0.16 + 0.1 * rng()) * grow), ry = rx * (0.6 + 0.3 * rng());
    const m = Math.round(crownN / K);
    // the bough to this clump: a strut from the trunk (at the trunk's own distance) up into the
    // clump. It was one splat as long as the bough on each side of its centre, lying at the clump's
    // distance, so from the side it floated free of the trunk and stuck out past both ends.
    if (n > 80) {
      const hb = Math.max(cb * 0.8, cyk - y0 - ry * 2.2);
      strut(out, tx(hb), y0 + hb, -d, cxk, cyk - ry * 0.3, -cdk, Math.max(0.04, tr * 0.5), mul3(C.pineBark, 0.45), 2, 1, kind);
    }
    const ss = Math.sqrt((rx * rx * 2.2) / Math.max(1, m)) * 1.1;
    // a dark core in each clump, so the sky does not show through it from the side
    // (in place of the clump's first splat, whose random numbers are still drawn)
    for (let i = 0; i < m; i++) {
      let ux = rng() * 2 - 1, uy = rng() * 2 - 1, uz = rng() * 2 - 1;
      const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
      if (uz < -0.3 && rng() < 0.7) uz = -uz;
      const rad = Math.pow(rng(), 0.4);
      let c = shade(col, ux, uy * 1.4, uz, 0.5, 0.75);
      c = mul3(c, 0.6 + 0.4 * rad);
      c = jitter(c, rng, 0.12);
      const s = ss * (0.6 + 0.6 * rng());
      if (i === 0 && m >= 6) { const cc = mul3(col, 0.55); out(cxk, cyk - ry * 0.1, -cdk, rx * 0.55, ry * 0.5, rx * 0.45, cc[0], cc[1], cc[2], 1, 0, 0, 0, 1, kind); continue; }
      // (wide and flat, with its width as the splat's y axis turned level: a beat lifts it by that)
      out(cxk + ux * rx * rad, cyk + uy * ry * rad, -(cdk - uz * rx * 0.7 * rad), s * 0.65, s * 1.2, s, c[0], c[1], c[2], 1, Q_YX[0], Q_YX[1], Q_YX[2], Q_YX[3], kind);
      if (out.due()) yield;
    }
  }
}

// Birch: a slender pale trunk with dark marks and an airy, light-green crown that droops at the
// edges. Young birches (height < 6) are mostly crown.
export function* birch(ctx, out, x, d, opts = {}) {
  const rng = opts.rng || ctx.rng;
  const H = opts.height || 12, Wc = opts.width || H * (0.38 + 0.12 * rng());
  const y0 = baseY(ctx, x, d, opts);
  const kind = opts.kind != null ? opts.kind : KIND.TREE;
  const leaf = opts.color || C.birchLeaf;
  const n = Math.max(1, Math.round(opts.n || coniferSplats(out, d, H, Wc) * 0.8));
  const lean = (rng() - 0.5) * 0.08;
  const tr = Math.max(0.035, H * 0.011, 0.0005 * d);
  const cb = H * (0.3 + 0.12 * rng());
  if (n <= 4) {
    out(x + lean * cb * 0.5, y0 + cb * 0.5, -d, tr * 1.2, cb * 0.45, tr, C.birchBark[0] * 0.85, C.birchBark[1] * 0.85, C.birchBark[2] * 0.85, 1, 0, 0, 0, 1, kind);
    const c = shade(leaf, -0.2, 0.8, 0.4, 0.6, 0.5);
    for (let k = 0; k < Math.min(3, n - 1) || k < 1; k++) out(x + lean * H * 0.7 + (k - 1) * Wc * 0.15, y0 + cb + (H - cb) * (0.45 + 0.15 * (k % 2)), -d, Wc * 0.3, (H - cb) * 0.3, Wc * 0.25, c[0], c[1], c[2], 1, 0, 0, 0, 1, kind);
    return;
  }
  // trunk: white with black marks, the shaded right side greyer
  const trunkN = clamp(Math.round(n * 0.12), 3, 40);
  const th = H * 0.85;
  for (let i = 0; i < trunkN; i++) {
    const t = (i + 0.5) / trunkN * th;
    const mark = rng() < 0.28 || t < 0.6;
    const c = mark ? [0.12, 0.11, 0.1] : mul3(C.birchBark, 0.9 + 0.1 * rng());
    out(x + lean * t, y0 + t, -d, tr * (1.1 - 0.5 * t / th), th / trunkN * 0.62, tr, c[0], c[1], c[2], 1, 0, 0, 0, 1, kind);
  }
  // crown: a few loose lumps up the upper trunk, light and airy, drooping outer twigs
  const crownN = n - trunkN;
  const K = 3 + Math.floor(rng() * 3);
  for (let k = 0; k < K; k++) {
    const f = (k + 0.5) / K;
    const cy = y0 + cb + (H - cb) * (0.15 + 0.75 * f);
    const w = Wc * 0.5 * (1 - 0.6 * f * f) * (0.8 + 0.4 * rng());
    const cx = x + lean * (cy - y0) + (rng() - 0.5) * w * 0.4;
    const m = Math.round(crownN / K);
    const ss = Math.sqrt((w * w * 3) / Math.max(1, m)) * 0.7;
    // foliage hangs from the twigs in short strands, so the crown reads as a soft drapery rather
    // than a ball. Each lump has a darker core, and the strands are fat enough to touch: thin
    // strands with sky between them came apart into a cloud of loose leaves at the sides of the frame.
    const per = m >= 24 ? 4 : 1;
    const core = m >= 8;     // drawn in place of the first strand, whose random numbers are still drawn
    if (core) {
      const cc = mul3(shade(leaf, 0, 0.3, 0.6, 0.55, 0.6), 0.62);
      out(cx, cy - w * 0.1, -d, w * 0.42, w * 0.36, w * 0.3, cc[0], cc[1], cc[2], 1, 0, 0, 0, 1, kind);
    }
    for (let i = 0; i < m; i += per) {
      let ux = rng() * 2 - 1, uy = rng() * 2 - 1, uz = rng() * 2 - 1;
      const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
      if (uz < -0.3 && rng() < 0.7) uz = -uz;
      const rad = 0.35 + 0.65 * Math.pow(rng(), 0.5);
      const len = per > 1 ? w * (0.25 + 0.3 * rng()) * (0.7 + 0.6 * Math.abs(ux)) : 0;
      let c = shade(leaf, ux, uy, uz, 0.55, 0.6);
      c = mul3(c, 0.6 + 0.45 * rad);
      const px = cx + ux * w * rad, py = cy + uy * w * 0.75 * rad, pd = d - uz * w * 0.6 * rad;
      for (let j = 0; j < per; j++) {
        const cc = jitter(mul3(c, 1 - 0.12 * j), rng, 0.12);
        const s = ss * (0.6 + 0.5 * rng());
        if (core && i === 0) continue;
        out(px + ux * j * len * 0.08, py - j * len / per, -pd, s * 0.85, per > 1 ? Math.max(s, len / per * 0.85) : s, s * 0.75, cc[0], cc[1], cc[2], 0.92, 0, 0, 0, 1, kind);
      }
      if (out.due()) yield;
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Placing trees with a shared budget: collect them first, then give each a share of the splats in
// proportion to its size on screen, capped at full detail.
// ---------------------------------------------------------------------------------------------
PAIR_OF.set(scotsPine, 0).set(spruce, 1).set(birch, 0);
function* drawPlan(ctx, out, plan, budget) {
  let sw = 0;
  for (const t of plan) sw += t.w;
  plan.sort((a, b) => a.nMax / a.w - b.nMax / b.w || a.d - b.d || a.x - b.x);
  let B = budget, wLeft = sw;
  for (const t of plan) {
    const share = wLeft > 0 ? (B * t.w) / wLeft : 0;
    t.n = Math.max(1, Math.min(t.nMax, Math.round(share)));
    B -= t.n; wLeft -= t.w;
  }
  for (const t of plan) {
    // (only trees out to the middle distance answer the beat: beyond GROVE_FAR they keep still)
    yield* t.fn(ctx, withMove(out, t.d > GROVE_FAR ? MOVE.STILL : grove(t.g)), t.x, t.d, { ...t.opts, n: t.n });
    if (out.due()) yield;
    if (out.n > out.limit) break;
  }
}
// One forest tree of the species mix at (wx, d): returns a plan entry.
function forestTree(ctx, out, W, wx, d, rng, opts = {}) {
  const pm = pineMix(W, wx, d);
  const u = rng();
  const Hc = canopyH(W, wx, d) * (opts.hk || 1);
  const y = opts.y != null ? opts.y : surfY(W, wx, d) - 0.15;
  let fn, H, Wd;
  if (opts.birch != null && u < opts.birch) { fn = birch; H = Hc * (0.55 + 0.3 * rng()); Wd = H * 0.45; }
  else if (u < (opts.birch || 0) + pm * 0.85) { fn = scotsPine; H = Hc * (0.95 + 0.25 * rng()); Wd = H * 0.4; }
  else { fn = spruce; H = Hc * (0.8 + 0.35 * rng()); Wd = H * (0.24 + 0.08 * rng()); }
  if (opts.young) H *= opts.young;
  // about one in five of the grown spruce-shaped trees is a larch (from the same draw, so the
  // forest is laid out as before): lighter, a little wider, on the other pair of beat groups
  const larch = fn === spruce && !opts.young && (u * 7.13) % 1 < 0.22;
  if (larch) Wd *= 1.15;
  const nMax = Math.round(coniferSplats(out, d, H, Wd) * (opts.detail || 1));
  return { fn, g: groveFor(fn, opts.side || 0, larch), x: wx - ctx.x0, d, w: (H * Wd) / (d * d), nMax: Math.max(1, nMax), opts: { rng, height: H, width: Wd, y, kind: opts.kind, open: !!opts.young, edge: !!opts.edge, ...(larch ? { color: C.larch, tip: C.larchTip } : {}) } };
}

// The forest seen from outside: trees on a world grid; those at an edge facing the camera are
// planned at full detail, the row behind at reduced detail, and a few inside as cheap spires that
// break the canopy line. The fill's forest mass does the rest.
function forestPlan(ctx, out, W, plan, dLo, dHi, sp, opts = {}) {
  const g0 = Math.floor((ctx.x0 - 8) / sp), g1 = Math.floor((ctx.x0 + ctx.length + 8) / sp);
  const k0 = Math.floor(dLo / sp), k1 = Math.floor(dHi / sp);
  for (let gk = k0; gk <= k1; gk++) {
    for (let gx = g0; gx <= g1; gx++) {
      const r = worldRng(ctx, 501, gx, gk);
      const wx = (gx + r()) * sp, d = (gk + r()) * sp;
      if (d < dLo || d >= dHi) continue;
      const side = sideOf(gx, gk);
      const s = surface(W, wx, d);
      if (s.t !== T.FOREST) {
        // scattered trees out in the open: young ones in clearings, stunted pines on the bog
        if ((s.t === T.OPEN || s.t === T.BOG || s.t === T.CLEARCUT) && r() < (s.t === T.BOG ? 0.03 : 0.01 + 0.12 * smooth(0.4, 0.5, s.f))) {
          const t = forestTree(ctx, out, W, wx, d, r, { birch: 0.4, young: s.t === T.BOG ? 0.35 : 0.3 + 0.5 * r(), scattered: true, y: s.y - 0.1, detail: opts.detail, side });
          plan.push(t);
        }
        continue;
      }
      const y = s.y - 0.15;
      const front = !isForest(W, wx, d - sp * 1.2);
      if (front) {
        plan.push(forestTree(ctx, out, W, wx, d, r, { birch: 0.18 * (1 - pineMix(W, wx, d)), y, detail: opts.detail, side, edge: opts.edge }));
        // undergrowth along the edge: young spruce and birch, so the foot of the wall is ragged
        // (on the other side of the pair from the tree it stands under)
        if (r() < (opts.under != null ? opts.under : 0.6)) plan.push(forestTree(ctx, out, W, wx + (r() - 0.5) * sp, d - sp * (0.3 + 0.4 * r()), r, { birch: 0.3, young: 0.12 + 0.25 * r(), y, detail: opts.detail, side: 1 - side }));
        continue;
      }
      const front2 = !isForest(W, wx, d - sp * 2.6) || !isForest(W, wx - sp * 1.5, d) || !isForest(W, wx + sp * 1.5, d);
      if (front2) { plan.push(forestTree(ctx, out, W, wx, d, r, { y, detail: 0.35 * (opts.detail || 1), side })); continue; }
      if (r() < (opts.inner != null ? opts.inner : 0.12)) {
        const t = forestTree(ctx, out, W, wx, d, r, { y, hk: 1.1, side });
        t.nMax = Math.min(t.nMax, 3);
        plan.push(t);
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Railway and ground props
// ---------------------------------------------------------------------------------------------

// Rock cuttings: stretches where grey rock rises beside the line. Kept below 1.6 m within 6 m of
// the track (the checker's rule), then steep up to the cutting's height, with ledges, strata,
// cracks and moss. One per 420 m world cell at most.
const RCELL = 420;
function cutting(W, i) {
  const key = 'c' + i;
  if (W.sites.has(key)) return W.sites.get(key);
  const c = makeCutting(W, i);
  W.sites.set(key, c);
  return c;
}
function makeCutting(W, i) {
  const r = makeRng(hashInts(W.ws, 601, i));
  if (r() > 0.32) return null;
  const len = 70 + 170 * r();
  const x0 = (i + 0.05) * RCELL + r() * (RCELL - len - 40);
  return { x0, x1: x0 + len, h: 3.5 + 4.5 * r(), seed: hashInts(W.ws, 602, i) };
}
function cuttingAt(W, wx) {
  const c = cutting(W, Math.floor(wx / RCELL));
  return c && wx > c.x0 - 10 && wx < c.x1 + 10 ? c : null;
}
// Height of the cutting's face top at world x (0 outside), tapering at the ends.
function cutH(W, c, wx) {
  const e = Math.min(wx - c.x0, c.x1 - wx);
  if (e <= 0) return 0;
  return c.h * smooth(0, 25, e) * (0.75 + 0.45 * noise1(wx / 13, c.seed & 0xffff));
}
// The face profile: height above rail at distance d for a face of top height h.
function faceY(h, d) {
  if (d < 5.4) return -0.6;
  if (d < 6) return lerp(-0.6, 1.45, (d - 5.4) / 0.6);
  return Math.min(h, 1.45 + (d - 6) * 3.2);
}
function* rockCutting(ctx, out, W, c, plan) {
  const rng = makeRng(c.seed ^ (ctx.index * 7919));
  // splat spacing from the budget, coarser if this chunk's stretch of face would take more than
  // about a third of the band's splats
  let area = 0;
  for (let x = 0.5; x < ctx.length; x += 1) { const h = cutH(W, c, ctx.x0 + x); if (h > 0.3) area += h + 1.5; }
  // Splats long along the line and short up the face: the bedding planes, ledges and the face's top
  // stay sharp (they were round splats 0.2 m and more across, 40 px at 6 m, and the face was a grey
  // smear), while the length along the line costs nothing that the motion blur does not take anyway.
  const k = Math.max(1 / Math.sqrt(Math.min(1.5, out.density)), Math.sqrt(area / (0.32 * 0.14 * ctx.count * 0.33)));
  const step = 0.32 * k, vstep = 0.14 * k;
  const salt = c.seed & 0xffff;
  for (let x = step / 2; x < ctx.length; x += step) {
    const wx = ctx.x0 + x, h = cutH(W, c, wx);
    if (h <= 0.3) continue;
    const dTop = 6 + (h - 1.45) / 3.2;
    const nv = Math.max(2, Math.round((h + 1.5) / vstep));
    for (let j = 0; j < nv; j++) {
      const v = (j + rng()) / nv;
      let y = lerp(-0.6, h, v);
      let d = y < 1.45 ? 5.4 + (y + 0.6) / 2.05 * 0.6 : 6 + (y - 1.45) / 3.2;
      const xx = x + (rng() - 0.5) * step;
      const wxx = ctx.x0 + xx;
      // jointed rock: irregular blocks (bedding planes across, joints up and down), each block
      // its own shade and set a little forward or back, dark cracks along the joints
      const by = y / 1.1 + 0.7 * noise1(wxx / 6, salt);
      const bx = wxx / 3.2 + 0.6 * noise1(y / 2, salt + 1) + 0.5 * Math.floor(by);
      const fy = by - Math.floor(by), fx = bx - Math.floor(bx);
      const bh = hashInts(salt, Math.floor(bx), Math.floor(by)) / 4294967296;
      const edge = Math.min(fy, 1 - fy, (Math.min(fx, 1 - fx)) * 1.3);
      d -= (bh - 0.5) * 0.35;
      let col = mix3(C.rock, C.rockDark, bh * 0.8);
      col = mix3(col, [0.46, 0.47, 0.44], smooth(0.75, 0.95, noise2(wxx / 2, y / 2, salt + 2)) * 0.5);  // pale lichen
      col = mix3(col, [0.1, 0.1, 0.1], smooth(0.07, 0.0, edge) * 0.6);                            // cracks
      col = mix3(col, [0.24, 0.3, 0.12], smooth(0.85, 0.97, fy) * smooth(1.5, 3, y) * 0.7 * (bh > 0.4 ? 1 : 0)); // moss on ledges
      col = mix3(col, [0.14, 0.14, 0.13], smooth(0.6, 0.8, noise2(wxx / 2.5, y / 9, salt + 3)) * 0.5);        // wet streaks
      const ny = fy > 0.85 ? 0.8 : 0.3, nz = 0.95;
      col = jitter(shade(col, -0.3 + 0.6 * bh, ny, nz, 0.62, 0.42), rng, 0.04);
      if (d < 6 && y > 1.5) y = 1.5;
      const q = quatUpTo(...norm3(0, ny * 0.5, nz));
      out.q(xx, y, -d, step * 0.75, vstep * 0.2, vstep * 0.7, col, 1, q, KIND.ROCK);
      if (out.due()) yield;
    }
    // heather and moss along the top edge
    if (rng() < 0.8) {
      const col = jitter(rng() < 0.5 ? C.heather : C.bilberry, rng, 0.15);
      out(x, h + 0.2, -(dTop + 0.3 + rng()), step * 1.6, 0.3, 0.6, col[0], col[1], col[2], 1, 0, 0, 0, 1, KIND.HEDGE);
    }
  }
  // young spruce and birch along the rim
  if (plan) {
    for (const { i, wx0 } of cellsAround(ctx, 3, 3)) {
      const r = worldRng(ctx, 603, i);
      const h = cutH(W, c, wx0);
      if (h < 1.5 || r() > 0.55) continue;
      const d = 6 + (h - 1.45) / 3.2 + 1 + 6 * r();
      const H = 2 + 7 * r(), isB = r() < 0.35;
      const Wd = H * (isB ? 0.45 : 0.3);
      plan.push({ fn: isB ? birch : spruce, g: groveFor(isB ? birch : spruce, i), x: wx0 - ctx.x0, d, w: (H * Wd) / (d * d), nMax: coniferSplats(out, d, H, Wd), opts: { rng: r, height: H, width: Wd, y: h - 0.2 } });
    }
  }
}

// The snow fence: horizontal grey timber boards with gaps on posts, a long screen set back from
// the line (continuous lines survive the motion blur; slats would not).
function* snowFence(ctx, out, W, d) {
  const step = 0.4, P = 3.6;
  for (let x = step / 2; x < ctx.length; x += step) {
    const wx = ctx.x0 + x;
    if (noise1(wx / 140, W.ws + 611) < 0.3 || cuttingAt(W, wx)) continue;    // gaps
    const y0 = ctx.terrain.height(wx, d);
    const k = 0.8 + 0.3 * worldHash(ctx, 612, Math.floor(wx / P));            // boards weather panel by panel
    // (boards 0.09 thick at 0.36 m apart ran together into one grey band: they are thinner now, each
    // weathered its own grey, so the dark between them shows)
    for (let b = 0; b < 5; b++) {
      const c = mul3([0.4, 0.38, 0.35], k * (0.8 + 0.3 * worldHash(ctx, 613, Math.floor(wx / P), b)) * (0.92 + 0.04 * b));
      out(x, y0 + 0.55 + b * 0.36, -d, step * 0.7, 0.062, 0.03, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.FENCE);
    }
    if (Math.abs(wx / P - Math.round(wx / P)) * P < step / 2) {
      out(x, y0 + 1.15, -(d - 0.06), 0.075, 1.2, 0.08, 0.15, 0.13, 0.11, 1, 0, 0, 0, 1, KIND.FENCE);
      const qs = quatXTo(0, 0.8, -0.6);       // the slanted strut behind each post
      out(x, y0 + 0.9, -(d + 0.9), 0.95, 0.05, 0.05, 0.18, 0.16, 0.13, 1, qs[0], qs[1], qs[2], qs[3], KIND.FENCE);
    }
    if (out.due()) yield;
  }
}

// Log stacks by a siding: a second track and long piles of logs with their pale cut ends facing
// the line. At most one per 1400 m world cell.
const LCELL = 1400;
function siding(W, i) {
  const key = 's' + i;
  if (W.sites.has(key)) return W.sites.get(key);
  const sd = makeSiding(W, i);
  W.sites.set(key, sd);
  return sd;
}
function makeSiding(W, i) {
  const r = makeRng(hashInts(W.ws, 621, i));
  if (r() > 0.42) return null;
  const x0 = (i + 0.1 + 0.4 * r()) * LCELL;
  return { x0, x1: x0 + 220 + 160 * r(), seed: hashInts(W.ws, 622, i) };
}
function sidingAt(W, wx) {
  const s = siding(W, Math.floor(wx / LCELL));
  return s && wx > s.x0 - 30 && wx < s.x1 + 30 ? s : null;
}
function* sidingProps(ctx, out, W, sd) {
  const rng = makeRng(sd.seed ^ ctx.index);
  // the siding's ballast, sleepers and rails at d 6.4..8.2 (rails 1.435 m apart)
  const step = 0.3;
  for (let x = step / 2; x < ctx.length; x += step) {
    const wx = ctx.x0 + x;
    if (wx < sd.x0 - 30 || wx > sd.x1 + 30) continue;
    const y = ctx.terrain.height(wx, 7.3) + 0.15;
    for (let k = 0; k < 3; k++) { const c = jitter(PAL.ballast, rng, 0.2); out(x, y, -(6.5 + 1.6 * rng()), step, 0.06, 0.5, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.GROUND); }
    if (Math.floor(wx / 0.65) !== Math.floor((wx - step) / 0.65)) out(x, y + 0.1, -7.3, 0.12, 0.05, 1.25, 0.22, 0.18, 0.15, 1, 0, 0, 0, 1, KIND.OTHER);
    for (const rd of [6.6, 8.0]) out(x, y + 0.2, -rd, step * 0.7, 0.04, 0.035, 0.38, 0.3, 0.24, 1, 0, 0, 0, 1, KIND.OTHER);
    if (out.due()) yield;
  }
  // log piles: several stacks with gaps, ends facing the camera (loose, rigid things: MOVE.STILL)
  const r2 = makeRng(sd.seed);
  let wx = sd.x0 + 10;
  while (wx < sd.x1 - 10) {
    const len = 12 + 30 * r2(), hgt = 1.8 + 1.6 * r2(), dd = 10 + 2.5 * r2();
    const birchy = r2() < 0.3;
    // the logs: rows packed like a honeycomb, each end a pale disc inside a dark bark ring, on a
    // dark backing (the shadow between the logs)
    let row = 0;
    for (let y = 0.16; y < hgt; y += 0.27, row++) {
      for (let px = wx + (row % 2) * 0.16; px < wx + len; px += 0.32) {
        const x = px - ctx.x0;
        if (x < -1 || x > ctx.length + 1) continue;
        const e = Math.min(px - wx, wx + len - px);
        if (y > hgt * smooth(0, 1.5, e) + 0.1) continue;
        const y0 = ctx.terrain.height(px, dd);
        const rr = 0.11 + 0.06 * rng();
        const end = birchy ? [0.7, 0.62, 0.46] : [0.66, 0.52, 0.33];
        const c = jitter(mul3(end, 0.8 + 0.2 * (y / hgt)), rng, 0.12);
        const jx = (rng() - 0.5) * 0.05, jy = (rng() - 0.5) * 0.05;
        if (out.density < 0.5) { out(x + jx, y0 + y + jy, -dd, rr * 0.9, rr * 0.9, 0.04, c[0] * 0.85, c[1] * 0.85, c[2] * 0.85, 1, 0, 0, 0, 1, KIND.OTHER, MOVE.STILL); continue; }
        // the log itself running back from its cut end (it was a flat dark disc, so from the side the
        // pile had no depth): bark, a little lighter up the pile, its front just behind the pale end
        const bk = 0.8 + 0.35 * (y / hgt);
        out(x + jx, y0 + y + jy, -(dd + 1.05), rr * 1.05, rr * 1.05, 0.5, 0.27 * bk, 0.18 * bk, 0.11 * bk, 1, 0, 0, 0, 1, KIND.OTHER, MOVE.STILL);
        out(x + jx, y0 + y + jy, -dd, rr * 0.62, rr * 0.62, 0.03, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER, MOVE.STILL);
        if (row % 2 === 0) out(x + 0.16, y0 + y + 0.13, -(dd + 0.3), 0.17, 0.15, 0.05, 0.08, 0.065, 0.05, 1, 0, 0, 0, 1, KIND.OTHER, MOVE.STILL);
      }
      if (out.due()) yield;
    }
    wx += len + 6 + 20 * r2();
  }
}

// A boulder: grey, lichen-spotted, mossy on top, set into the ground. Stands on surface(). Drawn as
// kit facetRock(): flat facets with hard edges (it was a blob() of a few soft splats the size of
// the rock, a woolly grey puff with no outline).
function* boulder(ctx, out, W, wx, d, r, rng) {
  const y0 = Math.min(surfY(W, wx, d), surfY(W, wx - r * 0.8, d), surfY(W, wx + r * 0.8, d), surfY(W, wx, d - r * 0.7));
  const col = mix3(C.rock, [0.5, 0.52, 0.45], 0.3 * rng());
  facetRock(out, wx - ctx.x0, y0, d, r, r * 0.85, r * 0.85, { color: col, rng, moss: 0.45, mossColor: [0.17, 0.24, 0.09], lichen: 0.7, n: d < 30 ? 250 : undefined });   // (fewer by the line, where the blur takes the detail)
  if (out.due()) yield;
}

// A cabin: red (falu) or dark timber, white trims, on a stone footing; maybe a jetty out over the
// water and a lit window at night. `wrong` > 0 for the repeating (logic) copy.
const CABIN_WALLS = [[0.45, 0.12, 0.08], [0.5, 0.15, 0.09], [0.4, 0.11, 0.08], [0.2, 0.15, 0.11], [0.52, 0.42, 0.22]];
function* cabin(ctx, out, W, wx, d, rng, opts = {}) {
  const wall = opts.wall || CABIN_WALLS[Math.floor(rng() * CABIN_WALLS.length)];
  const roof = opts.roof || (rng() < 0.6 ? [0.16, 0.15, 0.14] : [0.32, 0.2, 0.15]);
  const w = (6 + 4 * rng()) * (opts.scale || 1), dep = 5 + 2 * rng(), h = 3.2 + 0.8 * rng();
  const yaw = opts.yaw != null ? opts.yaw : (rng() - 0.5) * 0.3;
  const x = wx - ctx.x0;
  const y = (opts.y != null ? opts.y : surfY(W, wx, d)) - 0.3;
  const lampOut = out;
  // (on the beat in turns, the whole cabin on one group: see buildingOut; the dreamlike level's
  // repeating copy, which carries a kind of its own, stays as it was)
  if (opts.kind == null) out = buildingOut(out, wx, d);
  // (The cabin was kit house() as it comes: dull red, its windows a few dark cells of the wall's own
  // grid, nothing white but the corner boards. At 100 to 270 m across a lake that is a dim red smudge.
  // The wall is a stronger falu red now, and everything that makes such a cabin a drawing of itself is
  // laid over it in thin white members: framed windows with a glazing cross, a framed door, corner
  // boards, bargeboards up both verges and a fascia along the eaves, on a dark stone footing; a
  // stove pipe on the ridge, and from most of them a thread of wood smoke that billows.)
  const red = wall[0] > 0.3 && wall[1] < 0.2, wallK = red ? 1.3 : 1.12;
  yield* house(ctx, out, x, d, { w, depth: dep, h, roofH: dep * 0.42, wall: mul3(wall, wallK), roof, yaw, rng, y, windows: false, chimney: false, kind: opts.kind });
  const bk = opts.kind != null ? opts.kind : KIND.BUILDING;
  const trim = [0.78, 0.77, 0.72], hh = h + 0.4, rh = dep * 0.42;
  const cyw = Math.cos(yaw), syw = Math.sin(yaw), qy = quatYaw(yaw);
  const Pt = (lx, ly, lz) => [x + cyw * lx + syw * lz, y + ly, -d - syw * lx + cyw * lz];
  const fr = Math.max(0.05, 0.0011 * d);
  const bar = (a, b, r, c, n = 2) => { const p = Pt(a[0], a[1], a[2]), q = Pt(b[0], b[1], b[2]); strut(out, p[0], p[1], p[2], q[0], q[1], q[2], r, c, n, 1, bk); };
  const fz = dep / 2 + 0.08;
  // the stone footing
  bar([-w / 2, 0.22, fz], [w / 2, 0.22, fz], Math.max(0.16, fr * 1.6), [0.24, 0.24, 0.23], 4);
  // corner boards, the fascia and the bargeboards
  for (const sg of [-1, 1]) {
    bar([sg * w / 2, 0.4, fz], [sg * w / 2, hh, fz], fr * 1.2, trim, 3);
    bar([sg * (w / 2 + 0.3), hh - 0.12, dep / 2 + 0.3], [sg * (w / 2 + 0.3), hh + rh + 0.05, 0], fr * 1.2, mul3(trim, sg < 0 ? 1 : 0.8), 3);
    bar([sg * (w / 2 + 0.3), hh - 0.12, -dep / 2 - 0.3], [sg * (w / 2 + 0.3), hh + rh + 0.05, 0], fr * 1.2, mul3(trim, 0.7), 3);
  }
  bar([-w / 2 - 0.3, hh - 0.14, dep / 2 + 0.32], [w / 2 + 0.3, hh - 0.14, dep / 2 + 0.32], fr, trim, 4);
  // windows (and a door in the last bay of a cabin with three or more)
  const cols = Math.max(2, Math.floor(w / 2.6)), ww = Math.min(0.62, w / cols * 0.24), wy0 = 1.35, wh = Math.min(1.25, h - 1.9);
  const lit = opts.lit || rng() < 0.6, night = ctx.hour != null && (ctx.hour < 6.5 || ctx.hour > 19) && lit;
  const flat = (lx, ly, hw, hy, c) => { const p = Pt(lx, ly, fz); out(p[0], p[1], p[2], hw, hy, 0.03, c[0], c[1], c[2], 1, qy[0], qy[1], qy[2], qy[3], bk); };
  for (let k = 0; k < cols; k++) {
    const lx = ((k + 0.5) / cols - 0.5) * w;
    if (k === cols - 1 && cols >= 3) {
      for (const uy of [0.2, 0.5, 0.8]) flat(lx, 0.4 + uy * 2.0, 0.4, 0.3, mul3(trim, 0.92));
      bar([lx - 0.5, 0.4, fz + 0.02], [lx - 0.5, 2.45, fz + 0.02], fr * 0.8, mul3(wall, 0.5), 2); bar([lx + 0.5, 0.4, fz + 0.02], [lx + 0.5, 2.45, fz + 0.02], fr * 0.8, mul3(wall, 0.5), 2);
      continue;
    }
    if (!(night && k === 0)) for (const ux of [-0.5, 0.5]) for (const uy of [0.25, 0.75]) flat(lx + ux * ww, wy0 + uy * wh, ww * 0.42, wh * 0.21, uy > 0.5 ? [0.16, 0.2, 0.25] : [0.08, 0.09, 0.1]);
    for (const sg of [-1, 1]) bar([lx + sg * ww, wy0, fz + 0.03], [lx + sg * ww, wy0 + wh, fz + 0.03], fr, trim);
    for (const uy of [0, 0.5, 1]) bar([lx - ww, wy0 + uy * wh, fz + 0.03], [lx + ww, wy0 + uy * wh, fz + 0.03], uy === 0.5 ? fr * 0.7 : fr, trim);
  }
  // the stove pipe and its smoke
  const px = (rng() < 0.5 ? -1 : 1) * w * 0.22, smoky = rng() < 0.7;
  bar([px, hh + rh - 0.2, 0], [px, hh + rh + 1.0, 0], Math.max(0.13, fr * 1.5), [0.14, 0.14, 0.15], 2);
  if (smoky && opts.kind == null) {
    const p0 = Pt(px, hh + rh + 1.1, 0), dr = 0.5 + 0.8 * rng();
    for (let i = 0; i < 9; i++) {
      const f = i / 8, sz = (0.3 + 1.5 * f) * (1 + 0.004 * d), wob = Math.sin(i * 2.4 + dr * 9) * 0.5 * f;
      lampOut(p0[0] + dr * f * f * 9 + wob, p0[1] + 0.3 + f * 8, p0[2] - 0.3 * f, sz, sz * 0.85, sz * 0.7, 0.62 + 0.12 * f, 0.64 + 0.12 * f, 0.66 + 0.12 * f, 0.42 - 0.3 * f, 0, 0, 0, 1, KIND.OTHER, MOVE.VAPOUR);
    }
  }
  // a lit window at night
  if (night) {
    yield* lamp(ctx, lampOut, x + cyw * (0.5 / cols - 0.5) * w + syw * (fz + 0.04), y + wy0 + wh * 0.5, d - (-syw * (0.5 / cols - 0.5) * w + cyw * (fz + 0.04)), [1, 0.78, 0.45], { size: 0.35, halo: 0.6, chase: false });
  }
}
function* jetty(ctx, out, wx, d0, d1, y, rng) {
  const x = wx - ctx.x0;
  for (let d = d0; d > d1; d -= 0.5) {
    const c = jitter([0.36, 0.3, 0.23], rng, 0.1);
    out(x, y + 0.5, -d, 0.75, 0.06, 0.36, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER);   // boards 0.5 m apart, 0.36 m: they overlap
    if (Math.round(d * 2) % 4 === 0) for (const sx of [-0.7, 0.7]) out(x + sx, y + 0.1, -d, 0.06, 0.45, 0.06, 0.15, 0.12, 0.1, 1, 0, 0, 0, 1, KIND.OTHER);
  }
  if (out.due()) yield;
}
// Where the far shore of a lake is along world x: walk away from the camera until the terrain
// rises above the water.
function farShore(W, lk, wx) {
  for (let d = lk.dc; d < lk.dc + lk.rd * 1.5; d += 2) if (W.H(wx, d) > lk.level + 0.2) return d;
  return null;
}
function nearShore(W, lk, wx) {
  for (let d = lk.dc; d > lk.dc - lk.rd * 1.5; d -= 2) if (W.H(wx, d) > lk.level + 0.2 || lakeR(lk, wx, d) > 1) return d;
  return null;
}

// Lake furniture in a band: reeds along the shallows, a cabin with a jetty on the far shore.
function* lakeProps(ctx, out, W, dLo, dHi) {
  const seen = new Set();
  for (let x = -60; x < ctx.length + 60; x += 40) for (const lk of lakesNear(W, ctx.x0 + x)) seen.add(lk);
  for (const lk of seen) {
    if (lk.dc + lk.rd < dLo || lk.dc - lk.rd > dHi) continue;
    const rng = makeRng(hashInts(W.ws, 631, lk.f, lk.i, ctx.index));
    // reeds: in the shallows near either shore, in patches along world x
    if (lk.dc < 700) {
      const step = 0.5 + lk.dc * 0.004;
      for (let x = step / 2; x < ctx.length; x += step) {
        const wx = ctx.x0 + x;
        if (Math.abs(wx - lk.cx) > lk.rx * 1.3) continue;
        if (noise1(wx / 25, lk.salt + 3) < 0.45) continue;
        for (const side of [0, 1]) {
          const sd = side ? farShore(W, lk, wx) : nearShore(W, lk, wx);
          if (sd == null || sd < dLo || sd >= dHi || waterAt(W, wx, sd + (side ? -3 : 3)) !== lk) continue;
          const m = side ? 3 : 4;
          for (let k = 0; k < m; k++) {
            const dd = sd + (side ? -1 : 1) * (0.5 + 4 * rng());
            const hh = 1 + 0.8 * rng();
            const c = jitter(rng() < 0.45 ? [0.42, 0.41, 0.24] : [0.26, 0.32, 0.14], rng, 0.15);
            // (each reed was one upright splat that stood frozen: now a stem in two pieces that leans
            // with the music's sway, MOVE.SWAY, and every third one carries a brown head)
            const rx = x + (rng() - 0.5) * step, rr = Math.max(0.05, step * 0.3);
            swayStrut(out, rx, lk.level, -dd, rx + (k - 1.5) * 0.06 * hh, lk.level + hh, -dd, rr, c, 2, lk.level, KIND.HEDGE);
            if (k === 0 && sd < 260) swayBlob(out, rx - 0.09 * hh, lk.level + hh * 0.95, -dd, rr * 1.3, hh * 0.11, [0.3, 0.2, 0.11], lk.level, KIND.HEDGE);
          }
          if (out.due()) yield;
        }
      }
    }
    // a cabin on the far shore, facing across the water, with a jetty
    if (lk.cabin < 0.55 && lk.dc < 600) {
      const wx = lk.cx + (lk.cabinU - 0.5) * lk.rx * 0.9;
      const sd = farShore(W, lk, wx);
      if (sd != null) {
        const cd = sd + 7;
        const cr = makeRng(hashInts(W.ws, 632, lk.f, lk.i));
        if (cd >= dLo && cd < dHi) {
          yield* cabin(ctx, out, W, wx, cd, cr, {});
          yield* jetty(ctx, out, wx + 3, sd + 1, sd - 12, lk.level, cr);
          yield* birch(ctx, withMove(out, grove(groveFor(birch, lk.i))), wx - ctx.x0 - 7, cd + 2, { rng: cr, height: 11, y: surfY(W, wx - 7, cd + 2) });
        }
      }
    }
  }
}

// Transmission line: lattice pylons along the corridor and three conductors between them.
function* powerLines(ctx, out, W, dLo, dHi) {
  const SP = 320;
  for (const L of linesNear(W, ctx.x0 + ctx.length / 2, dHi)) {
    const P = [];
    for (let k = 0; k * SP < dHi + SP; k++) {
      const d = 60 + k * SP;
      const wx = L.wx0 + L.slope * d;
      P.push({ wx, d, y: ctx.terrain.height(wx, d) });
    }
    for (let k = 0; k < P.length; k++) {
      const p = P[k];
      if (p.d >= dLo && p.d < dHi) yield* pylon(ctx, out, p.wx - ctx.x0, p.d, p.y);
      if (k + 1 >= P.length) break;
      const p2 = P[k + 1];
      if (p2.d < dLo || p.d >= dHi) continue;
      // conductors: catenary between the cross-arm tips, drawn where they fall in this band
      for (const off of [-6, 0, 6]) {
        const ya = p.y + 26 + (off === 0 ? 4 : 0), yb = p2.y + 26 + (off === 0 ? 4 : 0);
        const len = Math.hypot(p2.wx - p.wx, p2.d - p.d);
        // Each piece runs from one point of the curve to the next, so it lies along the wire's true
        // slope (level pieces along a sagging curve made a broken, stair-stepped line), overlaps its
        // neighbours, and takes its thickness from its own distance, not the pylon's.
        const steps = Math.ceil(len / Math.max(1.2, 0.006 * Math.min(p.d, p2.d)));
        const at = (t) => [lerp(p.wx, p2.wx, t) + off - ctx.x0, lerp(ya, yb, t) - 9 * 4 * t * (1 - t), lerp(p.d, p2.d, t)];
        let a = at(0);
        for (let s = 0; s < steps; s++) {
          const b = at((s + 1) / steps);
          const d = (a[2] + b[2]) / 2, x = (a[0] + b[0]) / 2;
          if (d >= dLo && d < dHi && x >= 0 && x < ctx.length) {
            strut(out, a[0], a[1], -a[2], b[0], b[1], -b[2], Math.max(0.035, 0.0007 * d), [0.17, 0.17, 0.18], 1, 1, KIND.WIRE);
            if (out.due()) yield;
          }
          a = b;
        }
      }
    }
  }
}
// A lattice suspension tower, 30 m: four legs tapering from a 6 m square base to a narrow waist and
// on to the peak, cross-braced on every face, with one cross-arm carrying the outer conductors on
// insulator strings. Every member is a thin splat lying along the member (never a round blob, never
// a translucent panel), and its thickness follows distance at well under a pixel a metre, so the
// tower stays a drawing of a tower: a soft grey shape is what it must not become. Far towers drop
// the bracing they could not resolve anyway.
const PYLON_LEVELS = [0, 5.5, 10.2, 14.2, 17.5, 20, 23, 26, 28.2, 30];
const pylonHalf = (y) => (y < 20 ? 3 - 2.3 * (y / 20) : 0.7 - 0.38 * ((y - 20) / 10));
function* pylon(ctx, out, x, d, y0) {
  const steel = [0.44, 0.45, 0.45];
  const r = Math.max(0.065, 0.00045 * d), rb = r * 0.62;
  const lod = d < 220 ? 2 : d < 1100 ? 1 : 0;
  const tone = (k) => [steel[0] * k, steel[1] * k, steel[2] * k];
  const corners = [[-1, -1, 1.1], [1, -1, 0.92], [1, 1, 0.78], [-1, 1, 0.9]];   // sx, sz (-1 = towards the track), light
  const at = (c, y) => [x + c[0] * pylonHalf(y), y0 + y, -(d + c[1] * pylonHalf(y))];
  for (const c of corners) {
    strut(out, ...at(c, -0.3), ...at(c, 20), r, tone(c[2]), lod === 2 ? 10 : 4);
    strut(out, ...at(c, 20), ...at(c, 30), r * 0.85, tone(c[2]), lod === 2 ? 5 : 2);
  }
  if (lod > 0) {
    // faces: 0 is the one towards the track, then round the tower; the far ones only when close
    const faces = lod === 2 ? [0, 1, 2, 3] : [0];
    for (const f of faces) {
      const a = corners[f], b = corners[(f + 1) % 4], k = f === 0 ? 1 : f === 2 ? 0.7 : 0.85;
      const c = tone(k * 0.95);
      for (let i = 0; i + 1 < PYLON_LEVELS.length; i++) {
        const ya = PYLON_LEVELS[i], yb = PYLON_LEVELS[i + 1];
        if (lod === 2 && i > 0) strut(out, ...at(a, ya), ...at(b, ya), rb, c, 2);
        if (lod === 2 && ya < 20) {
          strut(out, ...at(a, ya), ...at(b, yb), rb, c, 3);
          strut(out, ...at(b, ya), ...at(a, yb), rb, c, 3);
        } else if (i % 2 === 0) strut(out, ...at(a, ya), ...at(b, yb), rb, c, 2);
        else strut(out, ...at(b, ya), ...at(a, yb), rb, c, 2);
      }
    }
    if (out.due()) yield;
  }
  // cross-arm: a level bottom chord through the tower, a top chord from the peak to each tip
  const armY = y0 + 27.4, z = -d, n = lod === 2 ? 6 : 3;
  strut(out, x - 7.2, armY, z, x + 7.2, armY, z, r * 0.85, tone(0.95), n * 2);
  for (const sx of [-1, 1]) {
    strut(out, x + sx * 0.4, y0 + 29.6, z, x + sx * 7.2, armY, z, rb, tone(sx < 0 ? 1.05 : 0.85), n);
    if (lod === 2) strut(out, x + sx * 3.6, armY, z, x + sx * 3.6, y0 + 28.5, z, rb, tone(0.9), 2);
    // the insulator string the conductor hangs from
    if (lod > 0) strut(out, x + sx * 6, armY, z, x + sx * 6, y0 + 26, z, r * 1.25, [0.2, 0.25, 0.24], 2);
  }
  if (out.due()) yield;
}

// Mist: pale banks lying low over water, bog and the hollows of the land, in stretches that come
// and go with a slow world noise. (Each bank was one splat up to 190 m long and 19 m thick at up
// to 0.18 opacity, and open heath a little lower than its surroundings counted as a hollow: where
// several overlapped, the mid band wore an even grey veil with a ruled top edge. Now a bank is a
// run of thin wisps at slightly different heights, dense in the middle and ragged at the ends,
// with clear air between banks; it keeps to water, bog and real hollows; and it billows
// (MOVE.VAPOUR).)
function* mist(ctx, out, W, dLo, dHi, cell, size) {
  const g0 = Math.floor((ctx.x0 - 2 * size) / cell), g1 = Math.floor((ctx.x0 + ctx.length + 2 * size) / cell);
  for (let gk = Math.floor(dLo / cell); gk * cell < dHi; gk++) {
    for (let gx = g0; gx <= g1; gx++) {
      const r = worldRng(ctx, 641, gx, gk, cell);
      const wx = (gx + r()) * cell, d = (gk + r()) * cell;
      if (d < dLo || d >= dHi) continue;
      const amt = smooth(0.5, 0.75, noise1(wx / 2600, W.ws + 642)) * (0.4 + 0.6 * noise2(wx / 900, d / 900, W.ws + 643));
      if (amt < 0.15) continue;
      const s = surface(W, wx, d);
      // hollows: lower than the ground round about
      const around = (W.H(wx - 3 * size, d) + W.H(wx + 3 * size, d) + W.H(wx, d + 3 * size)) / 3;
      const hollow = s.t === T.WATER ? 1 : s.t === T.BOG ? 0.7 : s.t === T.FOREST ? 0 : smooth(size * 0.06, size * 0.2, around - s.h);
      if (hollow * amt < 0.25 || r() > hollow * amt * 1.5) continue;
      const len = size * (1.2 + 1.2 * r()), thick = size * (0.035 + 0.03 * r()), n = 5 + Math.floor(r() * 4), op = (0.1 + 0.1 * r()) * Math.min(1, hollow * amt * 1.6);
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n - 0.5, e = 1 - 4 * t * t;                      // 1 in the middle, 0 at the ends
        const px = wx + t * len * 2 + (r() - 0.5) * len * 0.2 - ctx.x0, sx = (len / n) * (0.9 + 0.6 * r());
        const y = s.y + thick * (0.8 + 1.6 * r() * e), c = jitter(C.mist, r, 0.03);
        out(px, y, -(d + (r() - 0.5) * size * 0.5), sx, thick * (0.45 + 0.55 * e), sx * 0.4, c[0], c[1], c[2], op * (0.45 + 0.55 * e), 0, 0, 0, 1, KIND.OTHER, MOVE.VAPOUR);
      }
      if (out.due()) yield;
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Wildlife: red deer, moose, wolves, brown bears, a fox by the line, an eagle on a dead tree.
//
// Every animal is a handful of shaped splats: ellipsoids for the body, struts for legs, ears,
// tails and antlers, all tagged MOVE.FLASH (they brighten on the beat, they do not swell). They are drawn larger than life, and more so the further
// out they stand (wildK), because a life-size deer at 100 m is twelve pixels of brown.
//
// Where they stand is a pure function of the world (wildGroup, cached per world cell): each kind
// has a cell length along the line and a chance per cell, tries a few places in its cell and takes
// the first that is in the open and in plain view from the train: this side of a lake with the
// water behind it, the far shore with the water in front, the shallows, open heath, bog or
// clear-cut, the ground before a forest edge, or the strip between the line and the trees.
// ---------------------------------------------------------------------------------------------
const FLASH = MOVE.FLASH;
const wildK = (d) => 1.3 + 0.8 * smooth(15, 95, d);
const limbR = (r, d) => Math.max(r, 0.0007 * d);     // never much thinner than a pixel
// A thin straight member that answers the beat (as an animal's limb, with MOVE.FLASH) (kit strut() carries no motion class). a, b: [x, y, z].
function strutB(out, a, b, r, c, n, kind, move = FLASH) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz) || 1e-6;
  const q = quatXTo(dx / len, dy / len, dz / len), sl = Math.max((len / n) * 0.5, r);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    out(a[0] + dx * t, a[1] + dy * t, a[2] + dz * t, sl, r, r, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], kind, move);
  }
}
// An animal's own frame: u forward, h up, v to its right, in metres at life size; k scales it,
// yaw turns it (0 = heading along +x, positive turns it away from the line), slope shears it to
// the ground. E draws an ellipsoid (radii along u, h, v; pitch lifts its long axis from forward,
// tilt rolls it about that axis), S a strut between two points, sub a frame at a point of this one
// with a further turn (a head that looks round).
function beastFrame(out, x, y, z, yaw, k, slope = 0, kind = KIND.OTHER) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), qy = quatYaw(yaw), d = -z;
  const F = {
    k, d, near: cy >= 0 ? 1 : -1,      // the sign of v on the side towards the line
    P: (u, h, v) => [x + (cy * u + sy * v) * k, y + (h + slope * u) * k, z + (-sy * u + cy * v) * k],
    E(u, h, v, ru, rh, rv, c, pitch = 0, tilt = 0) {
      let q = qy;
      if (pitch) q = quatMul(q, quatRoll(pitch));
      if (tilt) q = quatMul(q, quatAxis(1, 0, 0, tilt));
      // A big part of the body (a barrel, a haunch, a shoulder) was one splat its own size: a soft
      // glow with no edge and no light on it. It is now seven: a core and a ring of six smaller
      // ones that fill the same outline and fall off twice as fast at the rim, the upper ones
      // lit and the lower ones in the body's own shade, so a back and a belly show.
      if (ru >= 0.17 && rh >= 0.12 && !tilt) {
        const cp = Math.cos(pitch), sp = Math.sin(pitch);
        for (let j = 0; j < 7; j++) {
          const a = (j * Math.PI) / 3, e = j === 6 ? 0 : 0.7, eu = e * ru * Math.cos(a), eh = e * rh * Math.sin(a);
          const du = eu * cp - eh * sp, dh = eu * sp + eh * cp, lk = j === 6 ? 1 : 1 + 0.2 * (dh / rh) - (dh < 0 ? 0.12 : 0), sz = j === 6 ? 0.62 : 0.46;
          const p = F.P(u + du, h + dh, v);
          out(p[0], p[1], p[2], ru * sz * k, rh * sz * k, rv * (j === 6 ? 1 : 0.8) * k, c[0] * lk, c[1] * lk, c[2] * lk, 1, q[0], q[1], q[2], q[3], kind, FLASH);
        }
        return;
      }
      const p = F.P(u, h, v);
      out(p[0], p[1], p[2], ru * k, rh * k, rv * k, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], kind, FLASH);
    },
    S(a, b, r, c, n = 1) { strutB(out, F.P(a[0], a[1], a[2]), F.P(b[0], b[1], b[2]), limbR(r * k, d), c, n, kind); },
    sub(u, h, v, turn) { const p = F.P(u, h, v); return beastFrame(out, p[0], p[1], p[2], yaw + turn, k, 0, kind); },
  };
  return F;
}
// Four legs, each with a joint. fu, hu: where the fore and hind legs leave the body; top: the
// height they leave it at; v: half the track; rr: thickness; st: stride (0 = standing square).
// The pair on the far side is darker, so the two pairs read apart.
function legs(F, fu, hu, top, v, rr, st, c, cLow, foot = 0.02) {
  for (const [u, sg, sw] of [[fu, 1, st], [fu, -1, -st], [hu, 1, -st], [hu, -1, st]]) {
    const hind = u < 0, k = sg === F.near ? 1 : 0.7;
    const ku = u + sw * 0.45 + (hind ? -0.1 : 0.035) * top, kh = top * (hind ? 0.54 : 0.5);
    F.S([u, top, sg * v], [ku, kh, sg * v], rr * 1.35, mul3(c, k), 2);
    F.S([ku, kh, sg * v], [u + sw - (hind ? 0.03 : 0) * top, foot, sg * v], rr, mul3(cLow || c, k), 2);
  }
}
const rot2 = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]; };

// A red deer: a hind, a stag (antlers, a dark mane, a size bigger) or a calf. a.pose: 'alert'
// (head up; a.look turns it to the train), 'graze', 'drink' (head right down) or 'walk'.
function drawDeer(out, x, y, z, a, r) {
  const k = a.k * (a.stag ? 1.12 : a.calf ? 0.62 : 1);
  const F = beastFrame(out, x, y, z, a.yaw, k, a.slope);
  const col = jitter(a.calf ? [0.5, 0.36, 0.21] : a.stag ? [0.41, 0.27, 0.16] : [0.46, 0.3, 0.17], r, 0.1);
  const dark = mul3(col, 0.55), pale = mix3(col, [0.74, 0.66, 0.5], 0.6), lit = mix3(col, [0.66, 0.5, 0.32], 0.5);
  const down = a.pose === 'graze' || a.pose === 'drink';
  legs(F, 0.4, -0.42, 0.82, 0.1, 0.032, a.pose === 'walk' ? a.st || 0.13 : 0.02, col, dark);
  F.E(0, 0.84, 0, 0.34, 0.07, 0.12, pale);                    // the pale underside
  F.E(0, 0.97, 0, 0.42, 0.17, 0.15, col);
  F.E(0.36, 0.99, 0, 0.2, 0.23, 0.16, col);
  F.E(-0.38, 1.01, 0, 0.21, 0.21, 0.16, col);
  F.E(-0.02, 1.13, 0, 0.38, 0.045, 0.1, lit);                 // the light along the back
  F.E(-0.57, 1.04, 0, 0.06, 0.13, 0.13, pale);                // the rump patch and the short tail
  F.E(-0.63, 0.98, 0, 0.035, 0.09, 0.035, dark);
  // neck and head
  const n0 = [0.48, 1.07], n1 = a.pose === 'drink' ? [0.84, 0.46] : a.pose === 'graze' ? [0.82, 0.56] : [0.72, 1.56];
  const np = Math.atan2(n1[1] - n0[1], n1[0] - n0[0]), nl = Math.hypot(n1[0] - n0[0], n1[1] - n0[1]);
  F.E((n0[0] + n1[0]) / 2, (n0[1] + n1[1]) / 2, 0, nl * 0.6, a.stag ? 0.135 : 0.11, a.stag ? 0.12 : 0.095, a.stag ? mul3(col, 0.72) : col, np);
  const hp = down ? -1.2 : -0.3;                               // the head's own pitch
  const Hd = F.sub(n1[0] + 0.02, n1[1] + (down ? -0.02 : 0.05), 0, down ? 0 : a.look || 0);
  const ax = Math.cos(hp), ay = Math.sin(hp);
  Hd.E(ax * 0.1, ay * 0.1, 0, 0.15, 0.08, 0.075, col, hp);
  Hd.E(ax * 0.24, ay * 0.24 - 0.01, 0, 0.07, 0.05, 0.045, mix3(col, dark, 0.5), hp);
  Hd.E(ax * 0.31, ay * 0.31 - 0.01, 0, 0.03, 0.03, 0.03, [0.08, 0.07, 0.06]);
  for (const sg of [-1, 1]) Hd.S(rot2([-0.02, 0.05, sg * 0.05], hp + 0.3), rot2([-0.08, 0.2, sg * 0.19], hp + 0.3), 0.034, sg === Hd.near ? col : dark);
  if (a.stag) {
    // antlers: a beam sweeping up and back on each side, a brow tine, a tray tine and a forked crown
    const bone = [0.58, 0.51, 0.38], ar = 0.021, t = hp + 0.3;
    for (const sg of [-1, 1]) {
      const A = rot2([-0.02, 0.07, sg * 0.05], t), B = rot2([-0.17, 0.42, sg * 0.2], t), Cc = rot2([-0.1, 0.8, sg * 0.28], t);
      const c = sg === Hd.near ? bone : mul3(bone, 0.78);
      Hd.S(A, B, ar * 1.2, c, 2); Hd.S(B, Cc, ar, c, 2);
      Hd.S(A, rot2([0.15, 0.24, sg * 0.1], t), ar, c, 1);
      Hd.S(B, rot2([0.02, 0.62, sg * 0.28], t), ar, c, 1);
      Hd.S(Cc, rot2([0.05, 1.0, sg * 0.31], t), ar, c, 1);
      Hd.S(Cc, rot2([-0.22, 1.0, sg * 0.22], t), ar, c, 1);
    }
  }
}

// A moose: tall pale legs under a deep dark body with a hump at the shoulder, a long drooping
// face and a bell under the chin; the bull carries broad palms. a.pose: 'stand' or 'feed' (the
// head lowered to the water). Standing in a lake its feet are under the water, which hides them.
function drawMoose(out, x, y, z, a, r) {
  const k = a.k * (a.calf ? 0.6 : a.bull ? 1.06 : 1);
  const F = beastFrame(out, x, y, z, a.yaw, k, a.slope);
  const col = jitter(a.calf ? [0.42, 0.29, 0.17] : [0.29, 0.2, 0.14], r, 0.1), dark = mul3(col, 0.55);
  const sock = a.calf ? mul3(col, 0.8) : [0.5, 0.46, 0.4], lit = mix3(col, [0.56, 0.45, 0.33], 0.55);
  legs(F, 0.52, -0.6, 1.25, 0.14, 0.05, 0.03, mix3(col, sock, 0.3), sock);
  F.E(0, 1.48, 0, 0.5, 0.32, 0.25, col);
  F.E(0.42, 1.58, 0, 0.32, 0.42, 0.27, col);
  F.E(-0.5, 1.46, 0, 0.3, 0.34, 0.26, col);
  F.E(0.4, 1.96, 0, 0.24, 0.1, 0.16, lit);                    // the hump, catching the light
  F.E(-0.12, 1.78, 0, 0.4, 0.05, 0.13, lit);
  const feed = a.pose === 'feed';
  const n0 = [0.7, 1.7], n1 = feed ? [1.08, 1.12] : [1.1, 1.74];
  const np = Math.atan2(n1[1] - n0[1], n1[0] - n0[0]), nl = Math.hypot(n1[0] - n0[0], n1[1] - n0[1]);
  F.E((n0[0] + n1[0]) / 2, (n0[1] + n1[1]) / 2, 0, nl * 0.62, 0.2, 0.15, col, np);
  const hp = feed ? -1.15 : -0.6, ax = Math.cos(hp), ay = Math.sin(hp);
  const Hd = F.sub(n1[0] + 0.03, n1[1] + 0.03, 0, feed ? 0 : a.look || 0);
  Hd.E(ax * 0.22, ay * 0.22, 0, 0.34, 0.15, 0.12, col, hp);
  Hd.E(ax * 0.54, ay * 0.54, 0, 0.16, 0.14, 0.11, dark, hp);  // the bulbous muzzle
  if (!a.calf) Hd.E(ax * 0.12 + 0.02, ay * 0.12 - 0.25, 0, 0.045, 0.13, 0.04, dark);   // the bell
  for (const sg of [-1, 1]) Hd.S(rot2([-0.04, 0.08, sg * 0.07], hp + 0.5), rot2([-0.14, 0.26, sg * 0.2], hp + 0.5), 0.045, sg === Hd.near ? col : dark);
  if (a.bull) {
    // palms: a broad plate out to each side, rising outward, with a row of points and a brow tine
    const bone = [0.58, 0.51, 0.38], t = hp + 0.6;
    for (const sg of [-1, 1]) {
      const c = sg === Hd.near ? bone : mul3(bone, 0.78);
      const pc = rot2([-0.06, 0.34, sg * 0.46], t);
      Hd.S(rot2([-0.02, 0.1, sg * 0.06], t), rot2([-0.05, 0.24, sg * 0.24], t), 0.04, c, 1);
      Hd.E(pc[0], pc[1], pc[2], 0.3, 0.045, 0.26, c, t, -sg * 0.75);
      for (const u0 of [-0.3, -0.1, 0.1]) Hd.S(rot2([u0, 0.46, sg * 0.62], t), rot2([u0 + 0.03, 0.6, sg * 0.72], t), 0.03, c, 1);
      Hd.S(rot2([0.02, 0.14, sg * 0.14], t), rot2([0.26, 0.24, sg * 0.28], t), 0.03, c, 1);
    }
  }
  if (a.level != null) ripple(out, x, z, a.level, k * 1.3);
}
// The water parting round the legs of an animal standing in a lake: a pale ring lying on it.
function ripple(out, x, z, level, k) {
  const w = C.waterStreak;
  out(x, level + 0.03, z + 0.2, 1.2 * k, 0.02, 0.4 * k, w[0], w[1], w[2], 0.55, 0, 0, 0, 1, KIND.GROUND);
}

// A wolf: lean and grey, deep in the chest and tucked up behind, long-legged, the head carried
// low and forward, a bushy tail hanging. a.pose: 'trot', 'stand' (a.look turns the head to the
// train) or 'howl' (sitting, muzzle to the sky).
function drawWolf(out, x, y, z, a, r) {
  const F = beastFrame(out, x, y, z, a.yaw, a.k, a.slope);
  const col = jitter(a.black ? [0.1, 0.1, 0.11] : [0.46, 0.45, 0.42], r, 0.1);
  const dark = a.black ? [0.05, 0.05, 0.06] : [0.2, 0.19, 0.18], pale = a.black ? [0.2, 0.2, 0.2] : [0.68, 0.66, 0.6];
  const head = (Hd, hp) => {
    const ax = Math.cos(hp), ay = Math.sin(hp);
    Hd.E(ax * 0.08, ay * 0.08, 0, 0.12, 0.085, 0.08, col, hp);
    Hd.E(ax * 0.24 + ay * 0.02, ay * 0.24 - ax * 0.02, 0, 0.1, 0.042, 0.042, pale, hp);
    Hd.E(ax * 0.34 + ay * 0.02, ay * 0.34 - ax * 0.02, 0, 0.026, 0.026, 0.026, [0.06, 0.06, 0.06]);
    for (const sg of [-1, 1]) Hd.S(rot2([0, 0.06, sg * 0.05], hp), rot2([-0.02, 0.2, sg * 0.075], hp), 0.03, dark);
  };
  if (a.pose === 'howl') {
    // sitting: haunches on the ground, the back sloping up to the shoulders, forelegs straight
    for (const sg of [-1, 1]) {
      F.S([0.2, 0.6, sg * 0.08], [0.24, 0.02, sg * 0.08], 0.036, sg === F.near ? pale : mul3(pale, 0.7), 3);
      F.S([-0.2, 0.22, sg * 0.1], [0.02, 0.03, sg * 0.11], 0.04, sg === F.near ? col : mul3(col, 0.7), 1);
    }
    F.E(-0.2, 0.2, 0, 0.2, 0.17, 0.15, col);
    F.E(0, 0.46, 0, 0.36, 0.14, 0.13, col, 0.95);
    F.E(0.16, 0.5, 0, 0.2, 0.07, 0.1, pale, 1.15);              // the pale chest
    F.E(-0.1, 0.56, 0, 0.3, 0.05, 0.09, dark, 0.95);            // the dark saddle
    F.E(0.26, 0.82, 0, 0.17, 0.11, 0.1, col, 1.2);              // the neck, stretched up
    head(F.sub(0.3, 0.98, 0, 0), 1.05);
    F.S([-0.36, 0.1, 0], [-0.72, 0.06, 0], 0.06, col, 2);
    F.S([-0.72, 0.06, 0], [-0.86, 0.07, 0], 0.05, dark, 1);
    return;
  }
  legs(F, 0.36, -0.4, 0.54, 0.08, 0.03, a.pose === 'trot' ? a.st || 0.15 : 0.02, mix3(col, pale, 0.4), pale);
  F.E(0.02, 0.575, 0, 0.3, 0.045, 0.09, pale);                // pale underneath
  F.E(0, 0.68, 0, 0.38, 0.13, 0.115, col);
  F.E(0.3, 0.68, 0, 0.17, 0.17, 0.125, col);
  F.E(-0.36, 0.7, 0, 0.17, 0.15, 0.125, col);
  F.E(-0.02, 0.8, 0, 0.36, 0.045, 0.09, dark);                // the dark saddle
  F.E(0.54, 0.82, 0, 0.18, 0.11, 0.1, col, 0.5);              // the ruff of the neck
  const low = a.pose === 'trot' && a.low ? 1 : 0;              // nose down, on a scent
  head(F.sub(0.68, 0.9 - 0.1 * low, 0, a.pose === 'stand' ? a.look || 0 : 0), a.pose === 'trot' ? -0.12 - 0.4 * low : -0.05);
  F.S([-0.5, 0.72, 0], [-0.72, 0.5, 0], 0.062, col, 2);       // the tail
  F.S([-0.72, 0.5, 0], [-0.82, 0.32, 0], 0.055, dark, 1);
}

// A brown bear: a great barrel on short thick legs, a hump at the shoulder, the head low, round
// ears, a paler muzzle. a.pose: 'walk', 'stand' (on all fours), 'fish' (head down to the water)
// or 'up' (reared on its hind legs).
function drawBear(out, x, y, z, a, r) {
  const k = a.k * (a.cub ? 0.46 : 1);
  const F = beastFrame(out, x, y, z, a.yaw, k, a.pose === 'up' ? 0 : a.slope);
  const col = jitter(a.cub ? [0.36, 0.25, 0.15] : [0.3, 0.2, 0.125], r, 0.1);
  const dark = mul3(col, 0.55), lit = mix3(col, [0.56, 0.44, 0.3], 0.55), tan = [0.6, 0.47, 0.3];
  const head = (Hd, hp) => {
    const ax = Math.cos(hp), ay = Math.sin(hp);
    Hd.E(ax * 0.14, ay * 0.14, 0, 0.2, 0.18, 0.17, col, hp);
    Hd.E(ax * 0.36 + ay * 0.06, ay * 0.36 - ax * 0.06, 0, 0.13, 0.08, 0.075, tan, hp);
    Hd.E(ax * 0.48 + ay * 0.06, ay * 0.48 - ax * 0.06, 0, 0.036, 0.036, 0.036, [0.06, 0.05, 0.05]);
    for (const sg of [-1, 1]) { const e = rot2([0.04, 0.18, sg * 0.13], hp); Hd.E(e[0], e[1], e[2], 0.05, 0.055, 0.04, sg === Hd.near ? lit : dark); }
  };
  if (a.pose === 'up') {
    for (const sg of [-1, 1]) {
      const near = sg === F.near, c = near ? col : dark, fu = near ? 0.16 : -0.14;   // one foot before the other
      F.S([fu * 0.4, 0.8, sg * 0.2], [fu + 0.06, 0.42, sg * 0.22], 0.16, c, 2);
      F.S([fu + 0.06, 0.42, sg * 0.22], [fu, 0.07, sg * 0.22], 0.125, c, 2);
      F.E(fu + 0.13, 0.06, sg * 0.22, 0.17, 0.06, 0.09, dark);
      F.S([0.12, 1.72, sg * 0.34], [0.5, 1.5, sg * 0.34], 0.11, near ? mix3(col, lit, 0.5) : dark, 2);   // the forelegs, held out before it
      F.S([0.5, 1.5, sg * 0.34], [0.74, 1.26, sg * 0.28], 0.095, near ? lit : dark, 2);
    }
    F.E(0, 0.88, 0, 0.32, 0.3, 0.34, col);
    F.E(0.02, 1.28, 0, 0.46, 0.35, 0.36, col, 1.5);
    F.E(0.06, 1.7, 0, 0.3, 0.26, 0.36, col);
    F.E(0.2, 1.36, 0, 0.3, 0.09, 0.2, lit, 1.5);                             // the paler chest
    head(F.sub(0.14, 1.98, 0, a.look || 0), -0.15);
    return;
  }
  legs(F, 0.5, -0.52, 0.62, 0.17, 0.095, a.pose === 'walk' ? 0.13 : 0.03, col, dark, 0.07);
  for (const [u, sg] of [[0.5, 1], [0.5, -1], [-0.52, 1], [-0.52, -1]]) F.E(u + 0.08 + (a.pose === 'walk' ? 0.13 * sg * (u > 0 ? 1 : -1) : 0), 0.05, sg * 0.17, 0.14, 0.05, 0.085, dark);
  F.E(0, 0.92, 0, 0.56, 0.3, 0.27, col);
  F.E(-0.48, 0.95, 0, 0.32, 0.33, 0.28, col);
  F.E(0.4, 1.04, 0, 0.3, 0.3, 0.27, col);
  F.E(0.36, 1.3, 0, 0.26, 0.09, 0.17, lit);                    // the grizzled hump
  F.E(-0.2, 1.2, 0, 0.36, 0.05, 0.15, lit);
  head(F.sub(0.84, a.pose === 'fish' ? 0.74 : 0.92, 0, a.pose === 'stand' ? a.look || 0 : 0), a.pose === 'fish' ? -0.75 : a.pose === 'walk' ? -0.3 : -0.12);
  if (a.level != null) ripple(out, x, z, a.level, k);
}

// A fox trotting along by the line: red, white under the chin and at the tip of a brush as long
// as its body, black legs and ears.
function drawFox(out, x, y, z, a, r) {
  const F = beastFrame(out, x, y, z, a.yaw, a.k, a.slope);
  const col = jitter([0.74, 0.36, 0.1], r, 0.08), black = [0.1, 0.08, 0.07], white = [0.78, 0.76, 0.7];
  legs(F, 0.2, -0.22, 0.28, 0.05, 0.022, a.pose === 'trot' ? 0.09 : 0.01, mix3(col, black, 0.5), black);
  F.E(0, 0.37, 0, 0.26, 0.1, 0.09, col);
  F.E(0.18, 0.37, 0, 0.11, 0.11, 0.09, col);
  F.E(-0.2, 0.38, 0, 0.11, 0.11, 0.09, col);
  F.E(0.22, 0.3, 0, 0.09, 0.05, 0.07, white);                  // the white bib
  F.E(0.3, 0.44, 0, 0.1, 0.07, 0.065, col, 0.5);
  const Hd = F.sub(0.37, 0.5, 0, a.pose === 'trot' ? 0 : a.look || 0);
  Hd.E(0.05, 0, 0, 0.085, 0.07, 0.07, col);
  Hd.E(0.15, -0.03, 0, 0.065, 0.03, 0.03, white);
  Hd.E(0.22, -0.03, 0, 0.02, 0.02, 0.02, black);
  for (const sg of [-1, 1]) Hd.S([0.0, 0.05, sg * 0.045], [-0.02, 0.18, sg * 0.07], 0.028, black);
  F.S([-0.28, 0.4, 0], [-0.62, 0.3, 0], 0.075, col, 3);        // the brush
  F.E(-0.7, 0.28, 0, 0.08, 0.065, 0.065, white);
}

// A dead pine with a sea eagle on top: a grey barkless trunk, a few broken boughs, and the bird
// sitting upright, dark, with a pale head, a yellow bill and a white tail.
function drawEagle(out, x, y, z, a, r) {
  const d = -z, grey = jitter([0.56, 0.54, 0.5], r, 0.08), H = a.h, lean = a.lean;
  const tr = Math.max(0.24, 0.0045 * d), tx = (h) => x + lean * h * h / H;
  for (let i = 0; i < 6; i++) {
    const h0 = H * i / 6, h1 = H * (i + 1) / 6;
    strutB(out, [tx(h0), y - 0.2 + h0, z], [tx(h1), y - 0.2 + h1, z], tr * (1 - 0.11 * i), mul3(grey, 0.72 + 0.055 * i), 4, KIND.TREE, 0);
  }
  for (let i = 0; i < 4; i++) {
    const h = H * (0.42 + 0.14 * i + 0.05 * r()), sg = i % 2 ? 1 : -1, len = (1.6 - 0.25 * i) * (0.7 + 0.6 * r());
    const dz = (r() - 0.5) * 0.8;
    strut(out, tx(h), y + h, z, tx(h) + sg * len, y + h + len * (0.25 + 0.4 * r()), z + dz, Math.max(0.08, 0.0016 * d), mul3(grey, 0.8), 2, 1, KIND.TREE);
  }
  const F = beastFrame(out, tx(H), y - 0.25 + H, z, a.yaw, a.k);
  const brown = [0.2, 0.14, 0.09], white = [0.78, 0.77, 0.72], yellow = [0.8, 0.62, 0.12];
  F.E(-0.07, 0.1, 0, 0.07, 0.15, 0.09, white, 0.25);          // the white tail, below the perch
  F.E(0, 0.42, 0, 0.3, 0.16, 0.17, brown, 1.35);              // the body, upright
  F.E(-0.07, 0.4, 0, 0.27, 0.07, 0.13, mul3(brown, 0.65), 1.3);   // the folded wing, darker
  F.E(0.06, 0.52, 0, 0.14, 0.09, 0.13, mix3(brown, white, 0.25), 1.35);
  F.E(0.06, 0.8, 0, 0.095, 0.1, 0.095, white);                 // the pale head
  F.E(0.17, 0.78, 0, 0.07, 0.035, 0.035, yellow, -0.4);        // the bill
  for (const sg of [-1, 1]) F.E(0.03, 0.04, sg * 0.06, 0.05, 0.04, 0.035, yellow);
}

// --- where they are -----------------------------------------------------------------------------
const WILD = {
  // cell: metres of line to a cell; p: the chance a cell has any; tries: places tried in the cell,
  // the first `lakes` of them along a lake in the cell, if it has one
  deer: { cell: 210, salt: 811, p: 0.9, tries: 6, lakes: 0, draw: drawDeer },
  moose: { cell: 1500, salt: 812, p: 0.6, tries: 10, lakes: 6, draw: drawMoose },
  wolf: { cell: 2800, salt: 813, p: 0.85, tries: 24, lakes: 6, draw: drawWolf },
  bear: { cell: 4600, salt: 814, p: 0.7, tries: 28, lakes: 8, draw: drawBear },
  fox: { cell: 2200, salt: 815, p: 0.6, tries: 8, lakes: 0, draw: drawFox },
  eagle: { cell: 2600, salt: 816, p: 0.6, tries: 10, lakes: 5, draw: drawEagle },
};
const isLand = (t) => t === T.OPEN || t === T.BOG || t === T.CLEARCUT || t === T.ROAD || t === T.GROUND;
// Ground an animal can stand on at (wx, d), given surface() there: land, and not one of the bog's
// dark pools, a log stack or the foot of a pylon.
function firm(W, s, wx, d) {
  if (!isLand(s.t) || (s.t === T.BOG && noise2(wx / 14, d / 9, W.ws + 33) > 0.6)) return false;
  if (d < 14 && sidingAt(W, wx)) return false;                  // the log stacks
  for (const L of linesNear(W, wx, d)) {                         // a pylon's feet (as powerLines() stands them)
    const pd = 60 + 320 * Math.max(0, Math.round((d - 60) / 320));
    if (Math.abs(d - pd) < 7 && Math.abs(wx - (L.wx0 + L.slope * pd)) < 7) return false;
  }
  return true;
}
// What lies straight out from world x, as far as the first forest: where that forest begins, the
// first water and where it ends, and the runs of open land.
function column(W, wx) {
  const c = { edge: 999, w0: 0, w1: 0, lake: null, open: [] };
  let run = null, inWater = false;
  for (let d = 9; d <= 170; d += 2) {
    const s = surface(W, wx, d), t = s.t;
    if (t === T.FOREST) { c.edge = d; break; }
    if (t === T.WATER) {
      if (!c.w0) { c.w0 = d; c.lake = s.lake; inWater = true; }
      if (inWater) c.w1 = d;
      run = null;
      continue;
    }
    inWater = false;
    if (!isLand(t)) { run = null; continue; }
    if (!run) { run = [d, d]; c.open.push(run); } else run[1] = d;
  }
  return c;
}
// The water's edge between a point on land and a point in the water at world x (the land side of it).
function waterEdge(W, wx, land, water) {
  for (let k = 0; k < 5; k++) { const m = (land + water) / 2; if (surface(W, wx, m).t === T.WATER) water = m; else land = m; }
  return land;
}
// The shore of the water nearest to d0 at world x: its near edge (far = false) or its far edge.
function shoreNear(W, wx, d0, far) {
  if (far) { for (let d = d0 + 10; d > d0 - 14; d -= 2) if (surface(W, wx, d).t === T.WATER) return d < d0 + 10 ? waterEdge(W, wx, d + 2, d) : null; }
  else for (let d = d0 - 10; d < d0 + 14; d += 2) if (surface(W, wx, d).t === T.WATER) return d > d0 - 10 ? waterEdge(W, wx, d - 2, d) : null;
  return null;
}
const reedy = (lk, wx) => noise1(wx / 25, lk.salt + 3) >= 0.45;      // as lakeProps() places the reeds
const saplings = (W, wx) => noise1(wx / 320, W.ws + 653);            // as trackside() thickens them
// Can a point y high at (wx, d) be seen from the train: straight out, and from 22 degrees before
// and after? Hills, forest, rock cuttings, log stacks, the snow fence and the thick stretches of
// young trees by the line can stand in the way.
const TAN22 = 0.404;
function inView(W, wx, d, y) {
  let ok = 0;
  for (const tn of [0, -TAN22, TAN22]) {
    const cam = wx - d * tn, at = (pd) => cam + (wx - cam) * pd / d, sight = (pd) => 2.6 + (y - 2.6) * pd / d;
    let clear = true;
    const cut = cuttingAt(W, at(7));
    if (cut && cutH(W, cut, at(7)) > Math.max(0.8, sight(7))) clear = false;
    if (clear && d > 13 && sidingAt(W, at(11)) && sight(11) < 3.6) clear = false;
    if (clear && d > 13.5) {
      const fx = d > 15.5 ? at(15) : wx;
      if (noise1(Math.floor(fx / 100) * 100 / 1700, W.ws + 652) > 0.7 && noise1(fx / 140, W.ws + 611) >= 0.3 && (d <= 16.5 || W.H(fx, 15) + 2.3 > sight(15))) clear = false;
    }
    if (clear && d > 26 && saplings(W, at(14)) > 0.52) {         // a screen of young trees by the line
      const t = surface(W, at(14), 14).t;
      if (t !== T.BOG && t !== T.WATER && t !== T.RIPRAP) clear = false;
    }
    for (let pd = 12; clear && pd < d - 2; pd = pd < 32 ? pd + 4 : pd * 1.25) {
      const px = at(pd), s = surface(W, px, pd);
      if (s.y + (s.t === T.FOREST ? canopyH(W, px, pd) : 0.25) > sight(pd)) clear = false;
    }
    if (clear) ok++; else if (tn === 0) return false;
  }
  return ok >= 2;
}
// A place to stand at world x, or null: { at, d, lake } with at one of 'shore' (this side of a
// lake, the water behind), 'far' (its far shore), 'wade' (in the shallows), 'open', 'edge' (before
// the forest wall) or 'strip' (between the line and the trees). want gives each a weight (0 or
// missing = never); lo and hi bound the distance (the strip apart).
function wildSpot(W, wx, r, want, lo = 36, hi = 125, tall = 1) {
  const c = column(W, wx), opts = [];
  const lk = c.lake;
  if (lk && c.w0 > 11) {
    const e0 = waterEdge(W, wx, c.w0 - 2, c.w0), wide = c.w1 - c.w0;
    if (want.shore && e0 >= (want.shoreLo || lo) + 2 && e0 <= hi) opts.push(['shore', e0 - 0.9 - r(), want.shore]);
    if (want.wade && e0 >= 19 && e0 <= hi - 8 && wide >= 10 && !reedy(lk, wx)) opts.push(['wade', Math.max(e0 + 2.5 + 3 * r(), 33), want.wade]);
    const cabinX = lk.cabin < 0.55 && lk.dc < 600 ? lk.cx + (lk.cabinU - 0.5) * lk.rx * 0.9 : Infinity;   // as lakeProps()
    if (want.far && wide >= 14 && c.w1 + 2 >= lo + 8 && c.w1 + 2 <= hi && !reedy(lk, wx) && Math.abs(wx - cabinX) > 16) opts.push(['far', waterEdge(W, wx, c.w1 + 2, c.w1) + 0.8 + r(), want.far]);
  }
  if (want.open) for (const [a, b] of c.open) {
    const a1 = Math.max(a + 2, lo), b1 = Math.min(b - 2, hi, c.edge - 10);
    if (b1 - a1 >= 6) opts.push(['open', a1 + (b1 - a1) * r() * r(), want.open]);
  }
  if (want.edge && c.edge >= lo + 8 && c.edge <= hi + 14) opts.push(['edge', c.edge - 6 - 3 * r(), want.edge]);
  if (want.strip && c.edge >= 15.5 && c.edge < 36 && saplings(W, wx) < 0.45) opts.push(['strip', clamp(c.edge - 4.5 - 2 * r(), 10.5, 24), want.strip]);
  while (opts.length) {
    let sum = 0;
    for (const o of opts) sum += o[2];
    let u = r() * sum, k = 0;
    while (k < opts.length - 1 && u > opts[k][2]) { u -= opts[k][2]; k++; }
    const [at, d0] = opts.splice(k, 1)[0];
    let d = d0;
    // towards the line until clear of the young trees that stand scattered before a forest edge
    if (at === 'open' || at === 'edge') for (let k = 0; k < 14 && d > lo + 2 && surface(W, wx, d).f >= 0.4; k++) d -= 2;
    d = d > 27.5 && d < 30 ? 27.5 : d >= 30 && d < 32.5 ? 32.5 : d;
    const s = surface(W, wx, d);
    if (at === 'wade' ? s.t !== T.WATER : !firm(W, s, wx, d)) continue;
    if (!inView(W, wx, d, s.y + tall)) continue;
    return { at, d, lake: lk };
  }
  return null;
}
// One animal's standing: its place on the ground (or in the water), the scale for its distance
// and the lie of the ground under it. Null where it cannot stand (water, forest). wade: standing
// in a lake instead, this deep at most (metres at life size).
function stand(W, wx, d, yaw, wade = 0) {
  const s = surface(W, wx, d);
  if (wade) {
    if (s.t !== T.WATER) return null;
    const k = wildK(d), lk = s.lake;
    return { wx, d, yaw, k, slope: 0, y: lk.level - Math.min(Math.max(0.1, lk.level - s.h), wade * k), level: lk.level };
  }
  if (!firm(W, s, wx, d)) return null;
  const k = wildK(d), y = s.y, c = Math.cos(yaw) * 0.45 * k, sn = Math.sin(yaw) * 0.45 * k;
  const f = surface(W, wx + c, d + sn), fy = f.t === T.WATER ? y : f.y, b = surface(W, wx - c, d - sn), by = b.t === T.WATER ? y : b.y;
  return { wx, d, yaw, k, slope: clamp((fy - by) / (0.9 * k), -0.3, 0.3), y: (fy + by + 2 * y) / 4 - 0.02 };
}
// Is a group of one of these kinds within `gap` metres along the line of world x? Small clearings
// draw every kind to the same spot, so each kind gives way to those before it in the order moose,
// bear, wolf, eagle, deer, fox: nothing grazes beside the wolves, and no two stand in one place.
function taken(W, wx, kinds, gap) {
  for (const kind of kinds) {
    const c = WILD[kind].cell;
    for (let i = Math.floor((wx - gap - 60) / c); i <= Math.floor((wx + gap + 60) / c); i++) {
      const g = wildGroup(W, kind, i);
      if (g && Math.abs(g.wx - wx) < gap) return true;
    }
  }
  return false;
}
// The animals of one world cell of one kind: null, or { kind, at, wx, d, list: [animal, ...] }.
function wildGroup(W, kind, i) {
  const key = kind + i;
  if (W.wild.has(key)) return W.wild.get(key);
  const g = makeWild(W, kind, i);
  if (W.wild.size > 6000) W.wild.clear();
  W.wild.set(key, g);
  return g;
}
function makeWild(W, kind, i) {
  const K = WILD[kind], r = makeRng(hashInts(W.ws, K.salt, i));
  if (r() > K.p) return null;
  const side = () => (r() < 0.5 ? 0 : Math.PI);                 // heading with the train or against it
  const lakes = [];
  if (K.lakes) for (let li = Math.floor(i * K.cell / LAKE_FAMS[0].cell) - 1; li <= Math.floor((i + 1) * K.cell / LAKE_FAMS[0].cell); li++) {
    const lk = lakeIn(W, 0, li);
    if (lk && lk.cx + lk.rx * 0.7 > i * K.cell && lk.cx - lk.rx * 0.7 < (i + 1) * K.cell) lakes.push(lk);
  }
  for (let t = 0; t < K.tries; t++) {
    let wx = (i + 0.04 + 0.92 * r()) * K.cell;
    const u0 = r(), u9 = r(), byLake = lakes.length > 0 && t < K.lakes;
    if (byLake) { const lk = lakes[Math.floor(u0 * lakes.length)]; wx = clamp(lk.cx + (u9 - 0.5) * 1.5 * lk.rx, i * K.cell + 1, (i + 1) * K.cell - 1); }
    const list = [];
    const add = (a, more) => { if (a) list.push(Object.assign(a, more, { seed: hashInts(W.ws, K.salt + 50, i, list.length) })); return !!a; };
    let sp = null;
    if (kind === 'deer') {
      sp = wildSpot(W, wx, r, { shore: 8, shoreLo: 12, far: 5, open: 3, edge: 2, strip: 1 }, 36, 125, 1);
      if (!sp || (sp.at === 'strip' && r() > 0.7)) continue;
      if (taken(W, wx, ['bear', 'wolf'], 180) || taken(W, wx, ['moose', 'eagle'], 40)) continue;
      const water = sp.at === 'shore' || sp.at === 'far', strip = sp.at === 'strip';
      const n = strip ? 1 + (r() < 0.45 ? 1 : 0) : water ? 2 + Math.floor(r() * 3) : 3 + Math.floor(r() * 4);
      const stagAt = r() < (strip ? 0.3 : 0.6) ? Math.floor(r() * n) : -1, k0 = wildK(sp.d), gap = (2.6 + 1.6 * r()) * k0;
      for (let j = 0; j < n; j++) {
        const ax = wx + (j - (n - 1) / 2) * gap + (r() - 0.5) * 1.5 * k0, u1 = r(), u2 = r(), u3 = r(), u4 = r();
        let d = sp.d + (u1 - 0.5) * (strip ? 2.5 : 7), yaw = side() + (u2 - 0.5) * 0.7, pose = u3 < 0.45 ? 'graze' : u3 < 0.8 ? 'alert' : 'walk';
        if (water) {
          const e = shoreNear(W, ax, sp.d, sp.at === 'far');
          if (e == null) continue;
          const far = sp.at === 'far' ? 1 : -1;
          if (j === 0 || (j === 1 && u3 < 0.6)) { d = e + far * 0.5; pose = 'drink'; yaw = (yaw > 1.5 ? Math.PI + far * (0.3 + 0.5 * u2) : -far * (0.3 + 0.5 * u2)); }
          else if (j === 1) { d = e + far * (1 + 2 * u1); pose = 'alert'; }
          else d = e + far * (2 + 5 * u1);
        }
        if (strip && d > sp.d + 1) d = sp.d + 1;
        if (d < 10.5) d = 10.5;                                 // never down on the railway's own ditch
        const stag = j === stagAt, calf = !stag && n >= 3 && j > 0 && u4 < 0.22;
        if (stag && pose === 'graze') pose = 'alert';
        add(stand(W, ax, d, yaw), { stag, calf, pose, st: (u1 < 0.5 ? -1 : 1) * (0.1 + 0.05 * u2), look: pose === 'alert' ? (yaw > 1.5 ? 1 : -1) * (strip || u4 > 0.4 ? 1.1 + 0.4 * u1 : 0) : 0 });
      }
      if (list.length < (strip ? 1 : 2)) continue;
    } else if (kind === 'moose') {
      sp = wildSpot(W, wx, r, byLake ? { wade: 5, shore: 1 } : { wade: 5, shore: 1, open: 1, edge: 1 }, 36, 120, 1.6);
      if (!sp) continue;
      const wade = sp.at === 'wade' ? 0.42 : 0, yaw = side() + (r() - 0.5) * 0.6, bull = r() < 0.6, two = r() < 0.4;
      if (!add(stand(W, wx, sp.d, yaw, wade), { bull, pose: wade && r() < 0.4 ? 'feed' : 'stand', look: r() < 0.4 ? (yaw > 1.5 ? 1 : -1) * 1.1 : 0 })) continue;
      if (two) {
        const dir = Math.cos(yaw) > 0 ? 1 : -1, k0 = wildK(sp.d), ax = wx - dir * (3.2 + 1.5 * r()) * k0;
        add(stand(W, ax, sp.d + (r() - 0.5) * 3, yaw + (r() - 0.5) * 0.5, wade), bull ? { bull: false, pose: wade ? 'feed' : 'stand' } : { calf: true, pose: 'stand' });
      }
      if (!list.length) continue;
    } else if (kind === 'wolf') {
      sp = wildSpot(W, wx, r, byLake ? { shore: 3, far: 2 } : { shore: 3, far: 2, open: 3, edge: 1.5 }, 36, 118, 0.7);
      if (!sp || taken(W, wx, ['moose', 'bear'], 150)) continue;
      const n = 3 + Math.floor(r() * 4), yaw0 = side(), dir = yaw0 ? -1 : 1, k0 = wildK(sp.d), black = r() < 0.15 ? Math.floor(r() * n) : -1;
      const howl = r() < 0.35 ? n - 1 : -1, looks = r() < 0.5 ? Math.floor(r() * n) : -1;
      let ax = wx + dir * n * 1.6 * k0, drift = 0;
      for (let j = 0; j < n; j++) {
        const u1 = r(), u2 = r();
        let d = sp.d + drift + (u1 - 0.5) * 2.2;
        if (sp.at === 'shore') { const e = shoreNear(W, ax, sp.d, false); if (e != null) d = e - 1 - 1.6 * u1; }
        if (sp.at === 'far') { const e = shoreNear(W, ax, sp.d, true); if (e != null) d = e + 1 + 1.6 * u1; }
        drift += (u2 - 0.5) * 2;
        const pose = j === howl ? 'howl' : j === looks ? 'stand' : 'trot';
        add(stand(W, ax, d, yaw0 + (u2 - 0.5) * (pose === 'trot' ? 0.2 : 0.6)), { pose, black: j === black, look: pose === 'stand' ? -dir * 1.2 : 0, st: (j % 2 ? -1 : 1) * (0.09 + 0.07 * u1), low: u1 > 0.72 });
        ax -= dir * (2.6 + 1.8 * r()) * k0;
      }
      for (const a of list) a.k *= 1.08;
      if (list.length < 3) continue;
    } else if (kind === 'bear') {
      sp = wildSpot(W, wx, r, byLake ? { shore: 3, wade: 3 } : { shore: 3, wade: 3, edge: 2, open: 2 }, 36, 108, 1.2);
      if (!sp || taken(W, wx, ['moose'], 120)) continue;
      const wade = sp.at === 'wade', yaw = side() + (r() - 0.5) * 0.5, dir = Math.cos(yaw) > 0 ? 1 : -1, u = r();
      const pose = wade ? (u < 0.6 ? 'fish' : 'stand') : u < 0.3 ? 'up' : u < 0.7 ? 'walk' : 'stand';
      if (!add(stand(W, wx, sp.d, yaw, wade ? 0.3 : 0), { pose, look: pose !== 'walk' && r() < 0.6 ? -dir * 1.0 : 0 })) continue;
      const cubs = !wade && r() < 0.4 ? 1 + (r() < 0.4 ? 1 : 0) : 0, k0 = list[0].k;
      for (let j = 0; j < cubs; j++) add(stand(W, wx - dir * (2.3 + 1.5 * j + 0.6 * r()) * k0, sp.d - 0.6 + 2.2 * r(), yaw + (r() - 0.5) * 0.8), { cub: true, pose: r() < 0.3 ? 'up' : 'walk', look: 0 });
    } else if (kind === 'fox') {
      // by the line: on the strip in front of the trees, or anywhere open within 45 m
      const near = r() < 0.7, d = near ? 11 + 13 * r() : 32.5 + 12 * r(), s = surface(W, wx, d);
      if (!firm(W, s, wx, d) || (near && saplings(W, wx) >= 0.45) || !inView(W, wx, d, s.y + 0.4)) continue;
      if (taken(W, wx, ['bear', 'wolf', 'moose', 'eagle', 'deer'], 40)) continue;
      const yaw = side() + (r() - 0.5) * 0.3, pose = r() < 0.65 ? 'trot' : 'stand';
      sp = { at: near ? 'strip' : 'open', d };
      if (!add(stand(W, wx, d, yaw), { pose, look: (yaw > 1.5 ? 1 : -1) * 1.2 })) continue;
      list[0].k *= 1.5;
    } else {
      sp = wildSpot(W, wx, r, byLake ? { shore: 3, far: 2 } : { shore: 3, far: 2, open: 2 }, 36, 112, 6);
      if (!sp || taken(W, wx, ['bear', 'wolf', 'moose'], 40)) continue;
      const a = stand(W, wx, sp.d, 0);
      if (!a) continue;
      add(a, { yaw: side(), k: a.k * 1.25, h: 6.5 + 3.5 * r(), lean: (r() - 0.5) * 0.14 });
    }
    return { kind, at: sp.at, wx, d: sp.d, list };
  }
  return null;
}
// The animals of this chunk whose distance falls in [dLo, dHi).
function* wildlife(ctx, out, W, dLo, dHi) {
  const log = globalThis.__pinewoodLog;                      // for scripts that look for them
  for (const kind in WILD) {
    const K = WILD[kind];
    for (const { i } of cellsAround(ctx, K.cell, 60)) {
      const fresh = !W.wild.has(kind + i);
      const g = wildGroup(W, kind, i);
      if (fresh) yield;                                        // finding a cell's animals can take a few milliseconds
      if (!g) continue;
      for (const a of g.list) {
        const x = a.wx - ctx.x0;
        if (a.d < dLo || a.d >= dHi || x < -8 || x > ctx.length + 8) continue;
        if (kind !== 'eagle' && a.level == null) {
          const sl = { deer: 0.8, moose: 1.1, wolf: 0.7, bear: 1.0, fox: 0.5 }[kind] * a.k * (a.calf || a.cub ? 0.6 : 1), cy = Math.abs(Math.cos(a.yaw));
          out(x, a.y + 0.05, -a.d, sl * (0.45 + 0.55 * cy), 0.02, sl * (0.45 + 0.55 * (1 - cy)), 0.03, 0.04, 0.03, 0.55, 0, 0, 0, 1, KIND.GROUND);
        }
        K.draw(out, x, a.y, -a.d, a, makeRng(a.seed));
        if (log && x >= 0 && x < ctx.length) log.push({ kind, at: g.at, wx: Math.round(a.wx), d: Math.round(a.d) });
        if (out.due()) yield;
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Birds of prey on the wing: one bird, always alone, in most stretches of BIRD_CELL metres of
// line, never two within 2.5 km of each other (so never two in one window): a white-tailed eagle or an
// osprey carrying a fish over a lake, a buzzard or a golden eagle over a bog, a clear-cut or the
// forest, a goshawk dashing low over open ground before the trees, and at dusk and dawn an owl in
// place of any of them (an eagle owl over the water, a great grey owl elsewhere).
//
// They fly (MOVE.FLY, through kit flyBody and flyWing, every piece of every bird with FLIGHT.SOAR):
// the shader carries them along the line, holds the wings as drawn, and every twelve seconds or so
// gives two slow beats. A bird heading along the line shows the window its wings end
// on (a stroke, not a bird), so a soarer faces the train, nose a little up, as a soaring bird
// hangs and drifts on the wind: the window sees it from below and in front, the way a field guide
// draws it, with the wings spread across the frame in their flat plank, shallow V or crooked M,
// the fingered hands, the pale head and the tail beyond. The goshawk, dashing past, is seen from
// the side and in front.
// A wing piece beats by its lift (amp per metre out from the body, so the tip travels most and the
// root not at all; the shader swings it from 0.35 of its lift above where it is drawn to 1.15 of
// it below): 0.3 for the eagles, osprey and buzzard, a little more for the goshawk (flap, flap,
// glide) and the owls (deep, soft beats). Body, head and tail carry none. Raptors once flapped like
// pigeons and then not at all; the owner asked for "flap sometimes, just slowly". They are drawn
// about 2 to 2.6 times life size.
//
// Where: in each world cell, the first of a few tries in the middle 36% of the cell where the
// bird can fly so that, from the train level with it and as it comes and goes, it stands clear
// of everything in front of it and above every tree top behind it (against the sky or the
// water), and below the top of a landscape window. Soarers fly the train's way (even flight
// cells, within 112 m of the line); the goshawk the other way, fast. The whole bird lies inside
// one near-band chunk, so no chunk border ever splits one.
// ---------------------------------------------------------------------------------------------
const BIRD_CELL = 4200, BIRD_SPAN = 0.36, NEAR_CHUNK = 200;   // cells' middles 0.64 * 4200 - 2 * 72 m of snapping apart at least: > 2.5 km
// Each kind in life-size metres. wing: points out along the span [distance from the body,
// leading edge, trailing edge (both along the body, forward +), height above the root]; arm and
// hand: the colours of the three rows of the wing (front to back) inside and outside the middle
// point; fingers: [count, length, sweep back of their tips, colour]; tail: [length, half width at
// the root, at the end, wedge (longer in the middle) 0..1, colour, bar colour or null]; body:
// [half length, radius, colour]; head: [forward of the body, radius, colour]. S: drawn scale;
// pitch: the nose lifted (radians; owls fly level, the rest are given one each);
// amp: the beat (lift per metre out from the body); clear: the drop below the bird its place was
// chosen to leave room for (kept from the old flap, so the birds fly where they did).
const RAPTOR = {
  seaEagle: {
    S: 2.2, amp: 0.3, clear: 0,
    wing: [[0.06, 0.2, -0.34, 0], [0.48, 0.24, -0.37, 0.04], [0.88, 0.2, -0.22, 0.08]],
    arm: [[0.24, 0.17, 0.11], [0.18, 0.13, 0.09], [0.12, 0.09, 0.07]], hand: [[0.2, 0.15, 0.1], [0.13, 0.1, 0.08], [0.1, 0.08, 0.06]],
    fingers: [7, 0.32, 0.02, [0.08, 0.065, 0.055]],
    tail: [0.3, 0.07, 0.15, 1, [0.78, 0.77, 0.72], null],
    body: [0.36, 0.13, [0.21, 0.15, 0.1]], head: [0.46, 0.075, [0.66, 0.6, 0.47]], bill: [0.6, 0.05, [0.8, 0.64, 0.15]],
  },
  golden: {
    S: 2.2, amp: 0.3, clear: 0,
    wing: [[0.06, 0.15, -0.26, 0], [0.42, 0.23, -0.38, 0.1], [0.84, 0.18, -0.2, 0.2]],
    arm: [[0.22, 0.15, 0.09], [0.28, 0.23, 0.19], [0.22, 0.19, 0.16]], hand: [[0.2, 0.14, 0.09], [0.3, 0.26, 0.21], [0.2, 0.17, 0.14]],
    fingers: [6, 0.3, 0.04, [0.07, 0.06, 0.05]],
    tail: [0.38, 0.08, 0.16, 0.2, [0.26, 0.2, 0.15], null],
    body: [0.36, 0.13, [0.2, 0.14, 0.09]], head: [0.42, 0.07, [0.6, 0.44, 0.2]], bill: [0.54, 0.035, [0.24, 0.22, 0.2]],
  },
  osprey: {
    S: 2.35, amp: 0.3, clear: 0,
    wing: [[0.05, 0.12, -0.17, 0], [0.38, 0.21, -0.11, 0.12], [0.84, 0.0, -0.14, 0.02]], reach: 0.92,
    arm: [[0.76, 0.75, 0.72], [0.7, 0.7, 0.68], [0.5, 0.49, 0.47]], hand: [[0.7, 0.7, 0.68], [0.5, 0.49, 0.47], [0.42, 0.41, 0.4]],
    fingers: [4, 0.2, 0.1, [0.1, 0.09, 0.08]],
    tail: [0.24, 0.05, 0.08, 0, [0.6, 0.58, 0.55], [0.35, 0.33, 0.31]],
    body: [0.28, 0.1, [0.78, 0.77, 0.74]], head: [0.34, 0.06, [0.78, 0.77, 0.74]], bill: [0.44, 0.03, [0.12, 0.11, 0.1]],
    carpal: [0.1, 0.08, 0.07],
  },
  buzzard: {
    S: 2.35, amp: 0.3, clear: 0,
    wing: [[0.05, 0.14, -0.22, 0], [0.38, 0.17, -0.25, 0.07], [0.66, 0.13, -0.15, 0.12]], reach: 0.77,
    arm: [[0.3, 0.2, 0.13], [0.74, 0.7, 0.62], [0.26, 0.22, 0.19]], hand: [[0.3, 0.21, 0.14], [0.74, 0.7, 0.63], [0.24, 0.2, 0.17]],
    fingers: [5, 0.2, 0.02, [0.1, 0.08, 0.07]],
    tail: [0.22, 0.05, 0.12, 0, [0.6, 0.54, 0.46], [0.3, 0.25, 0.2]],
    body: [0.24, 0.085, [0.33, 0.23, 0.15]], head: [0.27, 0.055, [0.36, 0.26, 0.17]], bill: [0.34, 0.022, [0.2, 0.18, 0.16]],
    carpal: [0.12, 0.09, 0.06], breast: [0.7, 0.64, 0.54],
  },
  goshawk: {
    S: 2.35, amp: 0.4, clear: 0.18,
    wing: [[0.05, 0.14, -0.22, 0], [0.3, 0.16, -0.24, 0.12], [0.5, 0.12, -0.12, 0.22]],
    arm: [[0.6, 0.6, 0.58], [0.5, 0.5, 0.49], [0.36, 0.36, 0.36]], hand: [[0.52, 0.52, 0.51], [0.4, 0.4, 0.4], [0.3, 0.3, 0.31]],
    fingers: [5, 0.11, 0.02, [0.14, 0.14, 0.15]],
    tail: [0.34, 0.06, 0.09, 0.1, [0.5, 0.5, 0.49], [0.22, 0.22, 0.23]],
    body: [0.27, 0.1, [0.66, 0.66, 0.64]], head: [0.3, 0.06, [0.2, 0.21, 0.23]], bill: [0.39, 0.025, [0.15, 0.15, 0.16]],
    brow: [0.78, 0.78, 0.76],
  },
  greatGrey: {
    S: 2.3, amp: 0.4, clear: 0.1, pitch: 0.1,
    wing: [[0.05, 0.13, -0.17, 0], [0.4, 0.15, -0.2, 0.05], [0.7, 0.1, -0.11, 0.08]],
    arm: [[0.5, 0.5, 0.48], [0.4, 0.4, 0.38], [0.24, 0.24, 0.23]], hand: [[0.46, 0.46, 0.44], [0.34, 0.34, 0.33], [0.2, 0.2, 0.19]],
    fingers: [5, 0.13, 0.03, [0.2, 0.2, 0.19]],
    tail: [0.2, 0.06, 0.09, 0, [0.5, 0.5, 0.48], [0.3, 0.3, 0.29]],
    body: [0.24, 0.1, [0.5, 0.5, 0.47]], head: [0.2, 0.17, [0.36, 0.36, 0.35]], bill: [0.36, 0.025, [0.8, 0.7, 0.2]],
    disc: [0.8, 0.8, 0.76],
  },
  eagleOwl: {
    S: 2.3, amp: 0.4, clear: 0.1, pitch: 0.1,
    wing: [[0.05, 0.14, -0.18, 0], [0.42, 0.16, -0.21, 0.05], [0.72, 0.1, -0.11, 0.08]],
    arm: [[0.66, 0.52, 0.32], [0.54, 0.41, 0.25], [0.26, 0.19, 0.12]], hand: [[0.62, 0.48, 0.3], [0.48, 0.36, 0.22], [0.22, 0.16, 0.1]],
    fingers: [5, 0.14, 0.03, [0.18, 0.13, 0.08]],
    tail: [0.2, 0.06, 0.1, 0, [0.6, 0.46, 0.28], [0.28, 0.2, 0.12]],
    body: [0.25, 0.11, [0.64, 0.5, 0.3]], head: [0.2, 0.15, [0.5, 0.38, 0.23]], bill: [0.35, 0.025, [0.2, 0.16, 0.12]],
    disc: [0.66, 0.54, 0.36], tufts: [0.22, 0.16, 0.1],
  },
};
// Further out, drawn larger still (as the animals: wildK), so a bird at 110 m reads as well as one at 50.
const raptorK = (d) => 0.92 + 0.18 * smooth(50, 110, d);
// How far a bird reaches from its middle, at its drawn scale: out to the wing tip.
const raptorReach = (R, d) => (R.reach || R.wing[R.wing.length - 1][0] + R.fingers[1]) * R.S * raptorK(d);   // (reach: the span its place was chosen for, before its wings were lengthened)

// The height a point d out from the line at world x bx must stand at to be seen from the train
// at camX clear of everything between (front) or, with behind, also above every tree top and
// hill beyond it (the line of tops seen from the eye, 2.6 m up).
function skyNeed(W, camX, bx, d, behind = true) {
  const at = (pd) => camX + (bx - camX) * pd / d, over = (pd, top) => 2.6 + (top - 2.6) * d / pd;
  let need = -Infinity;
  const c = cuttingAt(W, at(7));
  if (c) need = over(7, cutH(W, c, at(7)));
  if (saplings(W, at(14)) > 0.52) need = Math.max(need, over(14, surface(W, at(14), 14).y + 5.5));
  for (let pd = 10; pd < 2600; pd = pd < 40 ? pd + 4 : pd * 1.12) {
    if (!behind && pd > d - 4) break;
    const px = at(pd), s = surface(W, px, pd);
    need = Math.max(need, over(pd, s.y + (s.t === T.FOREST ? canopyH(W, px, pd) : 0.6)));
  }
  return need;
}
// Where the train stands, and where the bird then is along the line, as it comes into view, level
// with it and going: the shader carries a bird k of the way the train has still to come (k about
// 0.5 flying with the train, about -0.95 against it). o: the bird's offset from the eye along the line.
function birdViews(cx, d, dir) {
  const k = dir > 0 ? 0.515 : -0.95, g = k / (1 - k), res = [];
  for (const o of [-0.7 * d, 0, 0.7 * d]) { const bx = cx - o * g; res.push([bx - o, bx]); }
  return res;
}
function raptorAt(W, i) {
  const key = 'raptor' + i;
  if (W.wild.has(key)) return W.wild.get(key);
  const g = makeRaptor(W, i);
  if (W.wild.size > 6000) W.wild.clear();
  W.wild.set(key, g);
  return g;
}
function makeRaptor(W, i) {
  const r = makeRng(hashInts(W.ws, 830, i));
  if (r() > 0.85) return null;
  // the near lakes in the middle half of the cell: the first tries are over one of them
  const lakes = [], c0 = (i + 0.5 - BIRD_SPAN / 2) * BIRD_CELL, c1 = (i + 0.5 + BIRD_SPAN / 2) * BIRD_CELL, LC = LAKE_FAMS[0].cell;
  for (let li = Math.floor(c0 / LC) - 1; li <= Math.floor(c1 / LC) + 1; li++) {
    const lk = lakeIn(W, 0, li);
    if (lk && lk.dc - lk.rd < 90 && lk.cx + lk.rx * 0.6 > c0 && lk.cx - lk.rx * 0.6 < c1) lakes.push(lk);
  }
  for (let t = 0; t < 9; t++) {
    const u0 = r(), u1 = r(), u2 = r(), u3 = r(), u4 = r(), u5 = r(), byLake = t < 4 && lakes.length > 0;
    const dash = !byLake && u1 < 0.3;                    // a goshawk, low and the other way
    // a flight cell going the right way, its bird well inside one near-band chunk
    let wx = (i + 0.5 + BIRD_SPAN * (u0 - 0.5)) * BIRD_CELL;
    if (byLake) { const lk = lakes[Math.floor(u1 * lakes.length)]; wx = clamp(lk.cx + (u0 - 0.5) * 1.2 * lk.rx, c0, c1); }
    let fc = flightCell(wx);
    if ((fc.dir < 0) !== dash) fc = flightCell(fc.wx + FLY_CELL);
    const m = ((fc.wx % NEAR_CHUNK) + NEAR_CHUNK) % NEAR_CHUNK;
    if (m < 16) fc = flightCell(fc.wx + 2 * FLY_CELL); else if (m > NEAR_CHUNK - 16) fc = flightCell(fc.wx - 2 * FLY_CELL);
    const cx = fc.wx, c = column(W, cx), seed = hashInts(W.ws, 831, i, t);
    if (dash) {
      // over open ground before the trees, 6 to 9 m up, seen clear of everything in front of it
      const run = c.open.find(([a, b]) => b - a >= 10 && b >= 42 && a <= 78);
      if (!run) continue;
      const d = clamp(run[0] + (run[1] - run[0]) * (0.3 + 0.4 * u2), 40, 78);
      let ok = true;
      for (let x = cx - 0.5 * d; ok && x <= cx + 0.5 * d; x += 8) if (surface(W, x, d).t === T.FOREST) ok = false;
      if (!ok) continue;
      const y = surface(W, cx, d).y + 6 + 3 * u3, ext = raptorReach(RAPTOR.goshawk, d);
      if (birdViews(cx, d, fc.dir).some(([cam, bx]) => skyNeed(W, cam, bx, d, false) > y - ext * 0.6 - 0.8)) continue;
      return { type: 'goshawk', at: 'low', wx: cx, d, y, dir: fc.dir, yaw: -1.2, pitch: 0.45, bank: 0, seed };
    }
    // over the water or the open ground, 46 to 108 m out, nearer more often than not
    const spread = (a, b, u) => { const lo = Math.max(46, Math.min(a + 4, 90)), hi = clamp(b - 4, lo, 108); return lo + (hi - lo) * u * u; };
    let at = 'sky', d = 55 + 50 * u2 * u2;
    const run = c.open.find(([a, b]) => b - a >= 14 && b >= 50 && a <= 104);
    if (c.lake && c.w1 - c.w0 >= 14 && c.w1 >= 50 && c.w0 <= 104) { at = 'lake'; d = spread(c.w0, c.w1, u2); }
    else if (run) { at = 'open'; d = spread(run[0], run[1], u2); }
    const type = at === 'lake' ? (u3 < 0.5 ? 'seaEagle' : 'osprey') : at === 'open' ? (u3 < 0.55 ? 'buzzard' : 'golden') : (u3 < 0.55 ? 'golden' : 'buzzard');
    const R = RAPTOR[type], ext = raptorReach(R, d);
    const below = 0.45 * ext + 1.7 * R.clear * ext + 1.2, above = 0.45 * ext + 0.8;
    let need = -Infinity;
    for (const [cam, bx] of birdViews(cx, d, fc.dir)) need = Math.max(need, skyNeed(W, cam, bx, d) + below);
    const top = 2.6 + 0.4 * d - above;                   // about 22 degrees up, level with it
    if (need > top) continue;
    // facing the train, nose a little up, so the window sees it from below and in front: the
    // whole spread of its wings across the frame, the hand's fingers, the head and the tail beyond
    return { type, at, wx: cx, d, y: need + Math.min(3, top - need) * u5, dir: fc.dir, yaw: -Math.PI / 2 + (u2 - 0.5) * 0.7, pitch: 0.3 + 0.12 * u3, bank: (r() - 0.5) * 0.4, juv: u4 < 0.4, seed };
  }
  return null;
}

// One bird at (x, y, z), b from makeRaptor; type may be an owl standing in for it at dusk.
function drawRaptor(out, x, y, z, b, type, bank = b.bank, yaw = b.yaw) {
  const R = RAPTOR[type], S = R.S * raptorK(-z), dir = b.dir, sb = Math.sin(bank), cb = Math.cos(bank), d = -z, K = KIND.OTHER;
  const minR = 0.0008 * d;
  // the bird's own frame: u forward, s across (+: its right wing when it flies the train's way
  // along the line), w up from its back. It heads yaw away from the line (-pi/2: straight at the
  // train), lifts its nose by pitch and then rolls by bank about its own length.
  const pitch = R.pitch != null ? R.pitch : b.pitch || 0, sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
  const F0 = [dir * cy, 0, -sy], A0 = [dir * sy, 0, cy];
  const F = [F0[0] * cp, sp, F0[2] * cp], U1 = [-F0[0] * sp, cp, -F0[2] * sp];
  const A = [A0[0] * cb + U1[0] * sb, U1[1] * sb, A0[2] * cb + U1[2] * sb], U = [U1[0] * cb - A0[0] * sb, U1[1] * cb, U1[2] * cb - A0[2] * sb];
  const P = (u, s, w) => [x + (u * F[0] + s * A[0] + w * U[0]) * S, y + (u * F[1] + s * A[1] + w * U[1]) * S, z + (u * F[2] + s * A[2] + w * U[2]) * S];
  // a straight piece of wing or tail from a to e (local points), lift0..lift1 the flap along it
  const piece = (a, e, r, col, lift0, lift1, n) => {
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n;
      const pa = P(lerp(a[0], e[0], t0), lerp(a[1], e[1], t0), lerp(a[2], e[2], t0));
      const pb = P(lerp(a[0], e[0], t1), lerp(a[1], e[1], t1), lerp(a[2], e[2], t1));
      flyWing(out, pa[0], pa[1], pa[2], pb[0], pb[1], pb[2], Math.max(r, minR), col, 1, (pa[1] + pb[1]) / 2 - Math.max(0.02, lerp(lift0, lift1, (i + 0.5) / n)), K, FLIGHT.SOAR);
    }
  };
  const lift = (e) => R.amp * e * S;
  // body pieces are flat ovals facing the window: lay each along the body as the eye sees it (the
  // body foreshortened: a bird facing the train shows a short upright body, not a long bar across
  // its wings). across: a mark lying across the bird (a brow, an eye stripe), kept level.
  const vl = Math.hypot(y - 2.6, z) || 1, vY = (y - 2.6) / vl, vZ = z / vl;
  const fh = F[0], fv = -F[1] * vZ + F[2] * vY, fl = Math.hypot(fh, fv), fth = Math.atan2(fv, fh) / 2, QB = [0, 0, Math.sin(fth), Math.cos(fth)];
  const bodyC = (p, sx, sy, c, across = false) => flyBody(out, p[0], p[1], p[2], Math.max(across ? sx : Math.max(sy, sx * fl), minR), Math.max(sy, minR), c, across ? Q_ID : QB, K, FLIGHT.SOAR);
  const juv = type === 'golden' && b.juv;                // a young golden eagle: white wing patches and tail base
  for (const sg of [1, -1]) {
    const shade = sg > 0 ? 1 : 0.82;                     // the far wing a little darker
    const pts = R.wing;
    for (let j = 0; j + 1 < pts.length; j++) {
      const A = pts[j], B = pts[j + 1], chord = (A[1] - A[2] + B[1] - B[2]) / 2, r = chord / 8 * 1.35 * S;
      for (let k = 0; k < 4; k++) {
        const f = (k + 0.5) / 4, ua = lerp(A[1], A[2], f), ub = lerp(B[1], B[2], f);
        let col = (j === 0 ? R.arm : R.hand)[Math.min(2, Math.max(0, k - (k > 1 ? 1 : 0)))];
        if (juv && k > 0 && j === 1) col = k <= 2 ? [0.74, 0.72, 0.68] : col;
        const n = Math.max(1, Math.ceil(Math.hypot(B[0] - A[0], ub - ua) * S / (1.6 * r)));
        piece([ua, sg * A[0], A[3]], [ub, sg * B[0], B[3]], r, mul3(col, shade), lift(A[0]), lift(B[0]), n);
      }
    }
    // the fingers: the hand's primaries, spread
    const H = pts[pts.length - 1], [nf, fl, sweep, fc] = R.fingers, mid = (H[1] + H[2]) / 2;
    const rf = (H[1] - H[2]) / (2 * nf) * 1.2 * S;
    for (let q = 0; q < nf; q++) {
      const f = (q + 0.5) / nf, ub = lerp(H[1], H[2], f), len = fl * (1 - 0.45 * Math.pow(Math.abs(2 * f - 1.3) / 1.3, 1.5));
      piece([ub, sg * (H[0] - 0.04), H[3]], [ub + (ub - mid) * 0.7 - sweep, sg * (H[0] + len), H[3] + 0.04], rf, mul3(fc, shade), lift(H[0]), lift(H[0] + len), 2);
    }
    // the dark patch at the wrist: a short piece of wing, so that it beats with the wing it is on
    if (R.carpal) { const u = lerp(pts[1][1], pts[1][2], 0.3), e = pts[1][0]; piece([u + 0.04, sg * (e - 0.04), pts[1][3]], [u - 0.04, sg * (e + 0.04), pts[1][3]], 0.06 * S, mul3(R.carpal, shade), lift(e), lift(e), 1); }
  }
  // the tail: a fan of feathers behind the body, spread in the plane of the wings
  const [tl, tw0, tw1, wedge, tc, bar] = R.tail, u0 = -R.body[0] * 0.75, rt = tw1 / 3.2 * S;
  for (const f of [-1, -0.5, 0, 0.5, 1]) {
    const len = tl * (1 + wedge * 0.35 * (1 - Math.abs(f)) - (1 - wedge) * 0.08 * Math.abs(f));
    const a = [u0, f * tw0, 0], e = [u0 - len, f * tw1, 0];
    if (juv) { piece(a, [u0 - len * 0.65, f * lerp(tw0, tw1, 0.65), 0], rt, [0.74, 0.72, 0.68], 0, 0, 2); piece([u0 - len * 0.65, f * lerp(tw0, tw1, 0.65), 0], e, rt, [0.07, 0.06, 0.05], 0, 0, 1); }
    else if (bar) for (let k = 0; k < 4; k++) piece([lerp(a[0], e[0], k / 4), lerp(a[1], e[1], k / 4), 0], [lerp(a[0], e[0], (k + 1) / 4), lerp(a[1], e[1], (k + 1) / 4), 0], rt, k % 2 ? bar : tc, 0, 0, 1);
    else piece(a, e, rt, tc, 0, 0, 2);
  }
  // body, head and bill
  const [bl, br, bc] = R.body, [hu, hr, hc] = R.head, [bu, bR, bcol] = R.bill;
  bodyC(P(0, 0, 0), bl * S, br * S, bc);
  if (R.breast) bodyC(P(0.1, 0, -0.03), bl * 0.45 * S, br * 0.8 * S, R.breast);
  const owl = !!R.disc, hw = owl ? hr * 0.6 : 0.03;   // an owl's great round head stands up out of its shoulders
  bodyC(P(hu * 0.7, 0, 0.02), hr * 1.5 * S, br * 0.9 * S, mix3(bc, hc, 0.5));   // the neck
  bodyC(P(hu, 0, hw), hr * 1.25 * S, hr * S, hc);
  if (R.brow) bodyC(P(hu + 0.02, 0, 0.06), hr * 0.9 * S, hr * 0.3 * S, R.brow, true);
  if (owl) {
    bodyC(P(hu + hr * 0.8, 0, hw - 0.01), hr * 0.85 * S, hr * 0.8 * S, R.disc);                    // the pale face
    for (const sg of [1, -1]) {
      bodyC(P(hu + hr * 1.1, sg * hr * 0.42, hw + 0.01), 0.034 * S, 0.034 * S, R.tufts ? [0.8, 0.45, 0.08] : [0.8, 0.72, 0.15]);   // the eyes
      if (R.tufts) bodyC(P(hu + 0.02, sg * hr * 0.55, hw + hr + 0.03), 0.025 * S, 0.06 * S, R.tufts, true);                          // the ear tufts
    }
  }
  if (type === 'osprey') bodyC(P(hu + 0.03, 0, 0.03), hr * 1.1 * S, 0.018 * S, [0.12, 0.11, 0.1], true);   // the dark stripe through the eye
  bodyC(P(bu, 0, 0.01), bR * 1.6 * S, bR * S, bcol);
  if (type === 'osprey') {
    // the fish, carried head first under the body
    bodyC(P(0.04, 0, -0.17), 0.2 * S, 0.05 * S, [0.62, 0.64, 0.62]);
    bodyC(P(0.06, 0, -0.14), 0.15 * S, 0.025 * S, [0.3, 0.33, 0.32]);
    bodyC(P(-0.17, 0, -0.17), 0.04 * S, 0.045 * S, [0.5, 0.52, 0.5]);
  }
}
function* raptors(ctx, out, W) {
  const log = globalThis.__pinewoodLog;
  const h = ctx.hour != null ? ((ctx.hour % 24) + 24) % 24 : 12, dusk = h >= 18.4 || h < 7.2;
  for (const { i } of cellsAround(ctx, BIRD_CELL, 40)) {
    const fresh = !W.wild.has('raptor' + i);
    const b = raptorAt(W, i);
    if (fresh) yield;
    if (!b) continue;
    const x = b.wx - ctx.x0;
    if (x < -20 || x > ctx.length + 20) continue;
    const type = dusk ? (b.at === 'lake' ? 'eagleOwl' : 'greatGrey') : b.type;
    drawRaptor(out, x, b.y, -b.d, b, type);
    if (log && x >= 0 && x < ctx.length) log.push({ kind: 'raptor', type, at: b.at, wx: b.wx, d: Math.round(b.d), y: +b.y.toFixed(1), dir: b.dir });
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// Bands
// ---------------------------------------------------------------------------------------------
function* trackside(ctx, emit) {
  const out = makeOut(ctx, emit, { zMargin: 1 });
  const W = world(ctx);
  const N = ctx.count;
  out.limit = N * 0.62;
  const plan = [];

  // overhead line: masts every beat of world x, the field-side wires swooping between them
  yield* overheadLine(ctx, out, ctx.beatMetres || 56, { d: 3.6 });
  // a deer or a fox on the strip between the line and the trees (first, so the limit never drops them)
  yield* wildlife(ctx, out, W, ctx.zNear, 30);

  // rock cuttings
  const cuts = new Set();
  for (let x = 0; x <= ctx.length; x += 20) { const c = cuttingAt(W, ctx.x0 + x); if (c) cuts.add(c); }
  for (const c of cuts) yield* rockCutting(ctx, out, W, c, plan);
  const inCut = (wx) => { const c = cuttingAt(W, wx); return c && cutH(W, c, wx) > 0.5; };

  // a siding with log stacks
  const sds = new Set();
  for (let x = 0; x <= ctx.length; x += 20) { const s = sidingAt(W, ctx.x0 + x); if (s) sds.add(s); }
  for (const s of sds) yield* sidingProps(ctx, out, W, s);
  const inSiding = (wx) => !!sidingAt(W, wx);

  // the railway boundary: a post-and-wire fence in stretches, a snow fence further out in others
  const fenced = (x0) => noise1(x0 / 3000, W.ws + 651) > 0.4;
  if (fenced(ctx.x0)) {
    yield* fence(ctx, out, 7.4, { spacing: 3, height: 1.1, strands: 3, postColor: [0.28, 0.24, 0.2] });
    // (the wire fence's ends: kit fence() is laid chunk by chunk, so where a stretch of it begins or
    // ends its wires stopped in the air. A stout straining post with a brace stands at each end now.)
    for (const [open, ex, sg] of [[!fenced(ctx.x0 - ctx.length), 0.12, 1], [!fenced(ctx.x0 + ctx.length), ctx.length - 0.12, -1]]) {
      if (!open) continue;
      const y0 = ctx.terrain.height(ctx.x0 + ex, 7.4), pc = [0.24, 0.2, 0.16];
      strut(out, ex, y0 - 0.1, -7.4, ex, y0 + 1.35, -7.4, 0.075, pc, 4, 1, KIND.FENCE);
      strut(out, ex, y0 + 1.05, -7.4, ex + sg * 1.5, y0 + 0.05, -7.4, 0.045, pc, 4, 1, KIND.FENCE);
      out(ex, y0 + 1.38, -7.4, 0.09, 0.03, 0.09, 0.34, 0.3, 0.25, 1, 0, 0, 0, 1, KIND.FENCE);
    }
  }
  if (noise1(ctx.x0 / 1700, W.ws + 652) > 0.7) yield* snowFence(ctx, out, W, 15);

  // saplings and young trees close to the line: birch and spruce in dense stretches (they streak)
  const sp = 2.2;
  for (const { i, wx0 } of cellsAround(ctx, sp, 3)) {
    const dense = smooth(0.35, 0.7, noise1(wx0 / 320, W.ws + 653));
    const r = worldRng(ctx, 654, i);
    for (let k = 0; k < 3; k++) {
      if (r() > 0.08 + 0.7 * dense) continue;
      const wx = wx0 + r() * sp, d = 6.4 + Math.pow(r(), 1.4) * 15;
      if (inCut(wx) || (inSiding(wx) && d < 15)) continue;
      const s = surface(W, wx, d);
      if (s.t === T.WATER || s.t === T.FOREST || s.t === T.RIPRAP) continue;
      // thickest beside the forest; few out on the bog and the open heath
      if (r() > (s.t === T.BOG ? 0.12 : s.t === T.OPEN ? 0.25 + 0.75 * smooth(0.3, 0.48, s.f) : 1)) continue;
      const H = 1 + Math.min(4.5, (d - 5) * 0.3 * (0.3 + r()));
      const isB = r() < 0.35;
      const Wd = isB ? H * 0.5 : H * 0.36;
      plan.push({ fn: isB ? birch : spruce, g: groveFor(isB ? birch : spruce, i + k), x: wx - ctx.x0, d, w: (H * Wd) / (d * d), nMax: coniferSplats(out, d, H, Wd), opts: { rng: r, height: H, width: Wd, y: s.y - 0.1 } });
    }
  }
  // boulders
  for (const { i, wx0 } of cellsAround(ctx, 23, 3)) {
    const r = worldRng(ctx, 655, i);
    if (r() > 0.25) continue;
    const wx = wx0 + r() * 23, d = 8 + r() * 20;
    if (inCut(wx) || inSiding(wx)) continue;
    const s = surface(W, wx, d);
    if (s.t === T.WATER) continue;
    yield* boulder(ctx, out, W, wx, d, 0.4 + 1.2 * r() * r(), r);
  }
  // the forest edge where the forest comes close
  forestPlan(ctx, out, W, plan, 12, ctx.zFar, 4.2, { inner: 0.2, under: 0.25, edge: true });
  heathPlan(ctx, out, W, plan, 12, ctx.zFar);
  yield* bogLife(ctx, out, W, 8.5, ctx.zFar);
  yield* drawPlan(ctx, out, plan, Math.max(0, out.limit - out.n));

  // ground: ballast, cess, a dark ditch, then the cover (heather, bilberry, grass) and the surface
  out.limit = Infinity;
  const rest = out.left();
  yield* fillGround2(ctx, out, W, Math.round(rest * 0.05), 2.5, 3.6, (wx, d, rng) => jitter(PAL.ballast, rng, 0.28), 0);
  yield* fillGround2(ctx, out, W, Math.round(rest * 0.035), 3.6, 4.5, (wx, d, rng) => jitter([0.3, 0.28, 0.23], rng, 0.2), 0);
  yield* fillGround2(ctx, out, W, Math.round(rest * 0.045), 4.5, 5.6, (wx, d, rng) => {
    const wet = noise2(wx / 4, d * 2, W.ws + 656) > 0.62;
    return wet ? jitter([0.3, 0.33, 0.36], rng, 0.1) : jitter([0.1, 0.1, 0.07], rng, 0.2);
  }, -0.35);
  yield* fillGround2(ctx, out, W, Math.round(rest * 0.1), 5.6, 8, (wx, d, rng) => {
    const a = noise2(wx / 3, d / 2, W.ws + 657);
    return jitter(a < 0.35 ? C.heather : a < 0.7 ? C.bilberry : [0.24, 0.36, 0.12], rng, 0.18);
  }, 0.15, 0.5);
  yield* fillSurface(ctx, out, W, { dNear: 7.5, power: 1.3, cover: 4.5, mass: false, tuft: 30 });
}

// Simple dense ground strip for the trackside layers. lift raises it (tufts), round makes the
// splats thicker so ground cover reads as a texture rather than a floor.
function* fillGround2(ctx, out, W, n, dn, df, color, lift = 0, round = 0.12) {
  const rng = ctx.rng;
  const area = ctx.length * (df - dn);
  const r = Math.sqrt((4 * area) / (Math.PI * Math.max(1, n)));
  for (let i = 0; i < n; i++) {
    const x = rng() * ctx.length, d = dn + rng() * (df - dn);
    const c = color(ctx.x0 + x, d, rng);
    const s = d > 5.5 ? surface(W, ctx.x0 + x, d) : null;
    const y = s ? s.y : ctx.terrain.height(ctx.x0 + x, d);
    out(x, y + lift * rng() + 0.02, -d, r * (0.8 + 0.5 * rng()), r * round, r * 0.6, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.GROUND);
    if (out.due()) yield;
  }
}

function* near(ctx, emit) {
  const out = makeOut(ctx, emit, { detailK: 1.1 });
  const W = world(ctx);
  const dz = ctx.dials || {};
  out.limit = ctx.count * 0.62;
  // the animals first, so the limit never drops them
  yield* wildlife(ctx, out, W, 30, ctx.zFar);
  yield* raptors(ctx, out, W);
  yield* lakeProps(ctx, out, W, ctx.zNear, ctx.zFar);
  yield* powerLines(ctx, out, W, ctx.zNear, ctx.zFar);
  // boulders in the open and at forest edges
  for (const { i, wx0 } of cellsAround(ctx, 40, 4)) {
    const r = worldRng(ctx, 661, i);
    for (let k = 0; k < 3; k++) {
      const wx = wx0 + r() * 40, d = 30 + r() * 200, rad = 0.6 + 2 * r() * r();
      if (r() > 0.35) continue;
      const s = surface(W, wx, d);
      if (s.t === T.WATER || s.t === T.ROAD || s.t === T.FOREST) continue;
      yield* boulder(ctx, out, W, wx, d, rad, r);
    }
  }
  yield* stumps(ctx, out, W, ctx.zNear, 160);
  yield* fireweed(ctx, out, W, ctx.zNear, 260, ctx.count * 0.04);
  yield* bogLife(ctx, out, W, ctx.zNear, 170);
  if ((dz.logic || 0) > 0) yield* repeatingCabin(ctx, out, W, dz.logic);
  if ((dz.scale || 0) > 0) yield* giantSpruces(ctx, out, W, 80, ctx.zFar, 700, dz.scale);
  yield* mist(ctx, out, W, 40, ctx.zFar, 45, 30);
  const plan = [];
  forestPlan(ctx, out, W, plan, ctx.zNear, ctx.zFar, 5.5, { inner: 0.1 });
  heathPlan(ctx, out, W, plan, ctx.zNear, 240);
  yield* drawPlan(ctx, out, plan, Math.max(0, out.limit - out.n));
  yield* fillSurface(ctx, out, W, { power: 1.5, cover: 3.2, mass: true, massFrom: 5 });
}

// The bog. Its pools were flat dark shapes and nothing stood on it but a juniper now and then. Now
// cotton grass grows round the pools and in drifts over the moss: white tufts on thin stalks, which
// sway (MOVE.SWAY) and whose white answers the beat in chorus groups by place; and each pool carries
// a streak or two of the sky's light, so it reads as water lying in the peat and not as a hole.
function* bogLife(ctx, out, W, dLo, dHi) {
  const sp = 3.5;
  const g0 = Math.floor(ctx.x0 / sp), g1 = Math.floor((ctx.x0 + ctx.length) / sp);
  for (let gk = Math.floor(dLo / sp); gk <= Math.floor(dHi / sp); gk++) {
    for (let gx = g0; gx <= g1; gx++) {
      const cx = (gx + 0.5) * sp, cd = (gk + 0.5) * sp;
      if (bogVal(W, cx, cd) <= 0.77) continue;
      const r = worldRng(ctx, 761, gx, gk);
      const wx = (gx + r()) * sp, d = (gk + r()) * sp, u = r(), v = r();
      if (d < dLo || d >= dHi || !inXw(ctx, wx)) continue;
      const s = surface(W, wx, d);
      if (s.t !== T.BOG) continue;
      const pool = noise2(wx / 14, d / 9, W.ws + 33), x = wx - ctx.x0;
      if (pool > 0.7) {
        if (u < 0.6) out(x, s.y + 0.16, -d, 0.9 + 1.8 * v, 0.015, 0.07 + 0.0025 * d, C.waterStreak[0], C.waterStreak[1], C.waterStreak[2], 0.75, 0, 0, 0, 1, KIND.GROUND);
        continue;
      }
      // thick round the pools, thin drifts elsewhere
      if (u > 0.12 + 0.7 * smooth(0.52, 0.66, pool)) continue;
      const K = 1 + 0.6 * smooth(30, 160, d), m = 4 + Math.floor(v * 6), rr = Math.max(0.02, 0.0007 * d), mv = chorus(1 + 2 * (hashInts(gx >> 2, gk >> 2, 762) & 3));
      for (let k = 0; k < m; k++) {
        const px = x + (r() - 0.5) * 1.8, pd = d + (r() - 0.5) * 1.4, hh = (0.42 + 0.25 * r()) * K, ln = (r() - 0.5) * 0.2;
        swayStrut(out, px, s.y, -pd, px + ln, s.y + hh, -pd, rr, [0.4, 0.42, 0.24], 1, s.y);
        const ts = Math.max(0.04 * K, 0.001 * pd);
        out(px + ln, s.y + hh + ts * 0.5, -pd, ts, ts * 0.85, ts, 0.74, 0.74, 0.7, 1, 0, 0, 0, 1, KIND.OTHER, mv);
      }
      if (out.due()) yield;
    }
  }
}

// Stumps and slash in clearings and clear-cuts.
function* stumps(ctx, out, W, dLo, dHi) {
  for (const { i, wx0 } of cellsAround(ctx, 9, 1)) {
    const r = worldRng(ctx, 671, i);
    for (let k = 0; k < 6; k++) {
      const wx = wx0 + r() * 9, d = dLo + r() * (dHi - dLo);
      const s = surface(W, wx, d);
      if (!(s.t === T.CLEARCUT || (s.t === T.OPEN && s.f > 0.3))) continue;
      if (r() > (s.t === T.CLEARCUT ? 0.9 : 0.3)) continue;
      const rad = 0.25 + 0.15 * r();
      out(wx - ctx.x0, s.y + 0.3, -d, rad, 0.3, rad, 0.3, 0.24, 0.17, 1, 0, 0, 0, 1, KIND.OTHER);
      out(wx - ctx.x0, s.y + 0.62, -d, rad * 0.9, 0.05, rad * 0.9, 0.62, 0.52, 0.36, 1, 0, 0, 0, 1, KIND.OTHER);
    }
    if (out.due()) yield;
  }
}

// The open heath and the bog between the woods had little on them to answer the beat: a scattered
// young tree, and the floor of the frame still. Two things that grow there now stand on them:
// Junipers, dark grey-green columns 1.4 to 3.4 m high (half as large again by 220 m), from 12 m out, in loose patches (planned with the trees and
// drawn as a small spruce in the juniper's colours, on the pair of beat groups the spruces do not
// use, the two halves alternating by grid cell), and fireweed (rosebay willowherb) in drifts along
// the forest edges and in the clear-cuts, magenta spires over a green stem, drawn half as large
// again further out, their bloom on four chorus groups by place (neighbouring drifts answer on
// different beats; kit chorus()). Both keep out of the water, the road and the line's own strip.
const JUNIPER = [0.075, 0.12, 0.095], JUNIPER_TIP = [0.16, 0.21, 0.16];
function heathPlan(ctx, out, W, plan, dLo, dHi) {
  const sp = 8;
  const g0 = Math.floor((ctx.x0 - 4) / sp), g1 = Math.floor((ctx.x0 + ctx.length + 4) / sp);
  for (let gk = Math.floor(dLo / sp); gk <= Math.floor(dHi / sp); gk++) {
    for (let gx = g0; gx <= g1; gx++) {
      const r = worldRng(ctx, 741, gx, gk);
      const wx = (gx + r()) * sp, d = (gk + r()) * sp;
      if (d < dLo || d >= dHi) continue;
      const s = surface(W, wx, d);
      if (s.t !== T.OPEN && s.t !== T.BOG) continue;
      // (in patches: a heath with junipers, then a stretch with none)
      const p = (0.035 + 0.13 * smooth(0.35, 0.65, noise2(wx / 260, d / 260, W.ws + 742))) * (s.t === T.BOG ? 0.5 : 1);
      if (r() > p) continue;
      const H = (1.4 + 2 * r()) * (1 + 0.5 * smooth(60, 220, d)), Wd = H * (0.26 + 0.1 * r());   // (larger further out, so it still reads)
      plan.push({ fn: spruce, g: groveFor(spruce, sideOf(gx, gk), true), x: wx - ctx.x0, d, w: (H * Wd) / (d * d), nMax: Math.round(clamp(coniferSplats(out, d, H, Wd) * 2.5, 6, 160)), opts: { rng: r, height: H, width: Wd, y: s.y - 0.1, color: JUNIPER, tip: JUNIPER_TIP } });
    }
  }
}
const FIREWEED = [[0.76, 0.24, 0.58], [0.7, 0.2, 0.52], [0.8, 0.36, 0.64]], FW_STEM = [0.2, 0.28, 0.12];
function* fireweed(ctx, out, W, dLo, dHi, maxN) {
  const sp = 9, n0 = out.n;
  const g0 = Math.floor((ctx.x0 - 5) / sp), g1 = Math.floor((ctx.x0 + ctx.length + 5) / sp);
  for (let gk = Math.floor(dLo / sp); gk <= Math.floor(dHi / sp); gk++) {
    for (let gx = g0; gx <= g1; gx++) {
      if (out.n - n0 > maxN) return;
      const r = worldRng(ctx, 745, gx, gk);
      const wx = (gx + r()) * sp, d = (gk + r()) * sp;
      if (d < dLo || d >= dHi) continue;
      const s = surface(W, wx, d);
      // (The owner, December 2026: "a bit too densely placed and a bit too common". A drift was 6 to
      // 17 spires within 1.4 to 3.8 m, on a third of the clear-cut's cells and up to a third of an
      // edge's. Now 3 to 8 spires within 2 to 5 m, on under half as many cells, and only in the
      // patches of country where it grows at all (about a third of it): so a stretch of forest
      // has none, and then a clearing is pink with it.)
      const where = smooth(0.5, 0.68, noise2(wx / 420, d / 420, W.ws + 747));
      const p = (s.t === T.CLEARCUT ? 0.16 : s.t === T.OPEN ? 0.01 + 0.12 * smooth(0.25, 0.48, s.f) : 0) * where;
      if (r() > p) continue;
      const mv = chorus(2 * (hashInts(gx, gk, 746) & 3));
      const K = 1 + 0.5 * smooth(40, 220, d);           // (larger further out, so a drift still reads)
      const m = 3 + Math.floor(r() * 6), R = 2 + 3 * r();
      for (let k = 0; k < m; k++) {
        // (every number drawn before anything is skipped, so each chunk lays the drift out alike)
        const a = r() * Math.PI * 2, rr = R * Math.sqrt(r()), hh = 1.1 + 0.7 * r(), c = FIREWEED[Math.floor(r() * 3)];
        const px = wx + Math.cos(a) * rr, pd = d + Math.sin(a) * rr * 0.7;
        if (pd < dLo || !inXw(ctx, px)) continue;
        const s2 = surface(W, px, pd);
        if (s2.t === T.WATER || s2.t === T.ROAD || s2.t === T.FOREST) continue;
        const y = s2.y, h = hh * K, x = px - ctx.x0, rw = Math.max(0.05, 0.0011 * pd) * K;
        out(x, y + h * 0.3, -pd, rw * 0.6, h * 0.3, rw * 0.6, FW_STEM[0], FW_STEM[1], FW_STEM[2], 1, 0, 0, 0, 1, KIND.OTHER);
        // the spire: open flowers below, buds toward the tip, narrowing
        for (let j = 0; j < 3; j++) {
          const t = 0.62 + 0.13 * j, w = rw * (1.5 - 0.35 * j), kk = 1 - 0.12 * j;
          out(x, y + h * t, -pd, w, h * 0.09, w, c[0] * kk, c[1] * kk, c[2] * kk, 1, 0, 0, 0, 1, KIND.OTHER, mv);
        }
      }
      if (out.due()) yield;
    }
  }
}
const inXw = (ctx, wx) => wx >= ctx.x0 && wx < ctx.x0 + ctx.length;

function* mid(ctx, emit) {
  const out = makeOut(ctx, emit, { detailK: 1.6 });
  const W = world(ctx);
  const dz = ctx.dials || {};
  out.limit = ctx.count * 0.4;
  yield* powerLines(ctx, out, W, ctx.zNear, ctx.zFar);
  yield* settlements(ctx, out, W);
  yield* lakeProps(ctx, out, W, ctx.zNear, ctx.zFar);
  if ((dz.topology || 0) > 0) { yield* uprightLake(ctx, out, W, dz.topology); yield* forestIslands(ctx, out, W, 2600, 900, 2600, 120, 360, 50, 140, dz.topology, 1); }
  if ((dz.scale || 0) > 0) yield* giantSpruces(ctx, out, W, ctx.zNear, 2000, 1500, dz.scale);
  yield* mist(ctx, out, W, ctx.zNear, 1800, 180, 120);
  // the lit edge of the forest: cheap spires along edges that face the camera
  const plan = [];
  forestPlan(ctx, out, W, plan, ctx.zNear, 1100, 11, { inner: 0.0, detail: 0.6 });
  for (const t of plan) t.nMax = Math.min(t.nMax, 4);
  yield* drawPlan(ctx, out, plan, Math.max(0, out.limit - out.n));
  yield* fillSurface(ctx, out, W, {
    power: 1.2, cover: 3, maxR: 0.05, mass: true,
    // bare rock on the higher ground
    colorHook: (s, wx, d, c, isMass) => {
      if (isMass || s.t === T.WATER) return c;
      const hi = smooth(150, 260, s.h + 60 * noise2(wx / 300, d / 300, W.ws + 681));
      return hi > 0 ? mix3(c, C.rock, hi * 0.7) : c;
    },
  });
}

// A village round a white church, or a sawmill with its yards, in the mid distance.
function* settlements(ctx, out, W) {
  const i0 = Math.floor((ctx.x0 - 300) / SCELL), i1 = Math.floor((ctx.x0 + ctx.length + 300) / SCELL);
  for (let i = i0; i <= i1; i++) {
    const s = site(W, i);
    if (!s || s.dc < ctx.zNear || s.dc >= ctx.zFar) continue;
    const rng = makeRng(s.seed);
    if (s.mill) {
      const stillOut = withMoveStill(out);
      // long sheds, a chimney and stacks of timber
      yield* house(ctx, buildingOut(out, s.cx, s.dc), s.cx - ctx.x0, s.dc, { w: 60, depth: 18, h: 9, roofH: 3, wall: [0.36, 0.35, 0.33], roof: [0.3, 0.3, 0.31], windows: false, chimney: false, rng, y: W.H(s.cx, s.dc) - 0.5 });
      yield* house(ctx, buildingOut(out, s.cx + 50, s.dc + 25), s.cx - ctx.x0 + 50, s.dc + 25, { w: 35, depth: 14, h: 7, roofH: 2.5, wall: [0.45, 0.14, 0.09], roof: [0.22, 0.22, 0.22], windows: false, chimney: false, rng, y: W.H(s.cx + 50, s.dc + 25) - 0.5 });
      yield* stick(ctx, buildingOut(out, s.cx - 20, s.dc + 10), s.cx - ctx.x0 - 20, W.H(s.cx - 20, s.dc + 10), s.dc + 10, 28, 1.2, { color: [0.4, 0.38, 0.36], kind: KIND.BUILDING });
      for (let k = 0; k < 6; k++) {
        const bx = s.cx - 60 + 120 * rng(), bd = s.dc - 30 - 20 * rng();
        yield* blob(ctx, stillOut, bx - ctx.x0, W.H(bx, bd) + 1.5, bd, 9, 1.6, 4, { n: 20, color: [0.52, 0.42, 0.28], rng, kind: KIND.OTHER, inner: 0.2 });   // (timber stacks: rigid, MOVE.STILL)
      }
    } else {
      yield* church(ctx, buildingOut(out, s.cx, s.dc + 10), s.cx - ctx.x0, s.dc + 10, { rng, color: [0.74, 0.73, 0.69], roof: [0.2, 0.2, 0.22], spire: 14, h: 15, y: W.H(s.cx, s.dc + 10) });
      for (let k = 0; k < 14; k++) {
        const hx = s.cx + (rng() - 0.5) * s.R * 2.4, hd = s.dc + (rng() - 0.6) * s.R * 1.2;
        if (Math.abs(hx - s.cx) < 25 && Math.abs(hd - s.dc - 10) < 15) continue;
        yield* cabin(ctx, out, W, hx, hd, rng, { scale: 1.3, y: W.H(hx, hd), lit: true });
      }
    }
  }
}

// An out that tags every splat with one motion class (kit blob() and strut() and the tree
// functions have no slot for one): MOVE.STILL for rigid things, grove(g) for a kind of tree.
// Cached per out and class, so a forest of trees shares one wrapper per group.
const moveOuts = new WeakMap();
function withMove(out, move) {
  let byMove = moveOuts.get(out);
  if (!byMove) { byMove = new Map(); moveOuts.set(out, byMove); }
  let m = byMove.get(move);
  if (m) return m;
  m = (x, y, z, sx, sy, sz, r, g, b, o = 1, qx = 0, qy = 0, qz = 0, qw = 1, kind = KIND.OTHER) => out(x, y, z, sx, sy, sz, r, g, b, o, qx, qy, qz, qw, kind, move);
  m.q = (x, y, z, sx, sy, sz, c, o, q, k) => out(x, y, z, sx, sy, sz, c[0], c[1], c[2], o, q ? q[0] : 0, q ? q[1] : 0, q ? q[2] : 0, q ? q[3] : 1, k, move);
  m.due = out.due; m.left = out.left; m.density = out.density; m.detailK = out.detailK; m.ctx = out.ctx;
  Object.defineProperty(m, 'n', { get: () => out.n });
  Object.defineProperty(m, 'limit', { get: () => out.limit, set: (v) => { out.limit = v; } });
  byMove.set(move, m);
  return m;
}
const withMoveStill = (out) => withMove(out, MOVE.STILL);
// A building on the beat in turns: every splat of it that has no motion class of its own goes on
// grove group g (what already moves, a chimney's smoke, keeps its class; a lit window stays a plain
// light). The group comes from the building's place, any of the four, so of a village's houses a
// third to a half answer each beat and the next one along mostly does not.
const bldgOuts = new WeakMap();
function buildingOut(out, wx, d) {
  const g = hashInts(Math.round(wx), Math.round(d), 947) & 3;
  let byG = bldgOuts.get(out);
  if (!byG) { byG = []; bldgOuts.set(out, byG); }
  if (byG[g]) return byG[g];
  const mv = grove(g);
  const m = (x, y, z, sx, sy, sz, r, gg, b, o = 1, qx = 0, qy = 0, qz = 0, qw = 1, kind = KIND.OTHER, move = 0) =>
    out(x, y, z, sx, sy, sz, r, gg, b, o, qx, qy, qz, qw, kind, move || kind === KIND.LIGHT ? move : mv);
  m.q = (x, y, z, sx, sy, sz, c, o, q, k) => m(x, y, z, sx, sy, sz, c[0], c[1], c[2], o, q ? q[0] : 0, q ? q[1] : 0, q ? q[2] : 0, q ? q[3] : 1, k);
  m.due = out.due; m.left = out.left; m.density = out.density; m.detailK = out.detailK; m.ctx = out.ctx;
  Object.defineProperty(m, 'n', { get: () => out.n });
  Object.defineProperty(m, 'limit', { get: () => out.limit, set: (v) => { out.limit = v; } });
  byG[g] = m;
  return m;
}

// Far: the mountains. Dark forest up to a tree line, then grey rock, then snow on the summits.
// The terrain's own relief is smooth at this scale, so the far band adds sculpted relief of its own
// (ridged noise: sharp ridges, deep gullies) above the forest, ramping in from zero at 3.6 km so it
// meets the mid band. Shading follows the sculpted surface.
function farRelief(W, wx, d, h, up) {
  const ramp = smooth(3500, 4800, d);
  if (ramp <= 0) return 0;
  const n1 = 1 - Math.abs(2 * fbm2(wx / 1700, d / 1400, W.ws + 691, 3) - 1);     // peaks and main ridges
  // spurs and gullies running down the faces toward the camera (long in d): they catch the sun on
  // their left flanks and shade on the right, which is what makes a face read as carved
  const n2 = 1 - Math.abs(2 * fbm2(wx / 520, d / 1700, W.ws + 692, 2) - 1);
  const n3 = noise2(wx / 170, d / 600, W.ws + 690);
  const alt = smooth(300, 1200, h);
  let e = (n1 * n1 * 300 + n2 * n2 * 200 + n3 * 50 - 200) * alt * ramp;
  // level 1 (scale): in some stretches the peaks keep going up, into needles far taller than any
  // real mountain
  if (up > 0) e += towerPart(W, wx, d, n1, alt, up);
  return e;
}
function towerPart(W, wx, d, n1, alt, up) {
  if (n1 == null) { n1 = 1 - Math.abs(2 * fbm2(wx / 1700, d / 1400, W.ws + 691, 3) - 1); alt = 1; }
  return up * 3800 * Math.pow(n1, 8) * smooth(0.62, 0.85, noise1(wx / 7000, W.ws + 689)) * smooth(5500, 9000, d) * alt;
}
function* far(ctx, emit) {
  const out = makeOut(ctx, emit);
  const W = world(ctx);
  const dz = ctx.dials || {};
  const up = dz.scale || 0;
  if ((dz.topology || 0) > 0) yield* forestIslands(ctx, out, W, 7000, 4000, 9000, 400, 1400, 200, 420, dz.topology, 3);
  out.limit = Infinity;
  const n = out.left();
  const rng = ctx.rng;
  const dn = ctx.zNear, df = ctx.zFar, L = ctx.length;
  const Z = Math.log(df / dn);
  const Hs = (wx, d) => { const h = W.H(wx, d); return h + farRelief(W, wx, d, h, up); };
  // Most of the far ground hides behind the mid band's ridges and forest. Find, along x, the
  // highest angle the mid band reaches (conservatively: the lowest such angle within 700 m either
  // way, since the camera looks along slanted lines), and spend the splats on what rises above it.
  const OX = 100, M = 800, occ = [];
  for (let wx = ctx.x0 - M; wx <= ctx.x0 + L + M; wx += OX) {
    let a = -1;
    for (const dd of [350, 500, 700, 1000, 1400, 1900, 2500, 3000]) a = Math.max(a, (W.H(wx, dd) + 15 - 2.6) / dd);
    occ.push(a);
  }
  const occMin = occ.map((_, k) => { let m = Infinity; for (let j = Math.max(0, k - 7); j <= Math.min(occ.length - 1, k + 7); j++) m = Math.min(m, occ[j]); return m; });
  const hidden = (x, d, y) => (y - 2.6) / d < occMin[Math.round((x + M) / OX)] - 0.006;
  // the visible share sets the splat size, so the visible faces stay covered
  let vis = 0;
  for (let k = 0; k < 300; k++) {
    const d = dn * Math.pow(df / dn, rng()), x = rng() * L, h = W.H(ctx.x0 + x, d);
    if (!hidden(x, d, h + farRelief(W, ctx.x0 + x, d, h, up))) vis++;
  }
  const fv = clamp(vis / 300, 0.15, 1);
  for (let i = 0; i < n; i++) {
    let d = 0, x = 0, wx = 0, h0 = 0, y = 0;
    for (let t = 0; t < 6; t++) {
      d = t === 0 ? dn * Math.pow(df / dn, (i + rng()) / n) : dn * Math.pow(df / dn, rng());
      x = rng() * L; wx = ctx.x0 + x;
      h0 = W.H(wx, d);
      y = h0 + farRelief(W, wx, d, h0, up);
      if (!hidden(x, d, y)) break;
    }
    const dens = (n / d / Z) / L / fv;
    let r = clamp(Math.sqrt(2.6 / (Math.PI * dens)), 0.0012 * d, 0.03 * d);
    if (up > 0 && y - h0 > 300) r = Math.min(0.05 * d, r * (1 + Math.min(2, towerPart(W, wx, d, null, 1, up) / 1200)));   // the towers' huge faces
    const e = Math.max(40, r);
    const hx = (Hs(wx + e, d) - y) / e, hd = (Hs(wx, d + e) - y) / e;
    const nn = norm3(-hx, 1, hd);
    const slope = 1 - nn[1];
    // zones by altitude, with a ragged tree line and snow lying longer in gullies and on gentle slopes
    const tl = 950 + 300 * noise2(wx / 2000, d / 2000, W.ws + 693) + 80 * (noise2(wx / 300, d / 300, W.ws + 694) - 0.5);
    const sl = 1750 + 350 * noise2(wx / 2500, d / 2500, W.ws + 695) + 250 * (noise2(wx / 250, d / 200, W.ws + 696) - 0.5);
    const gully = noise2(wx / 420, d / 300, W.ws + 692);
    let c;
    if (y < tl) {
      c = mix3([0.06, 0.1, 0.07], [0.1, 0.14, 0.09], noise2(wx / 600, d / 600, W.ws + 697));
      if (y < tl - 80 && bogVal(W, wx, d) > 0.8) c = [0.3, 0.3, 0.2];
    } else if (y < tl + 120) c = mix3([0.08, 0.12, 0.08], [0.3, 0.29, 0.22], (y - tl) / 120);
    else c = mix3([0.4, 0.39, 0.37], [0.27, 0.27, 0.28], noise2(wx / 200, d / 150, W.ws + 698));
    // gullies and ribs running down the faces (toward the camera): dark furrows, snow-filled higher up
    const fur = 1 - Math.abs(2 * fbm2(wx / 520, d / 1700, W.ws + 692, 2) - 1);
    const furrow = smooth(0.45, 0.2, fur) * (0.6 + 0.4 * noise2(wx / 90, d / 500, W.ws + 700));
    if (y > tl) c = mul3(c, 1 - 0.35 * furrow);
    const snowy = smooth(sl - 50, sl + 50, y + 150 * (0.5 - Math.abs(gully - 0.5)) + 520 * furrow - 220 * smooth(0.5, 0.8, fur) - 350 * Math.max(0, slope - 0.4));
    if (snowy > 0) c = mix3(c, C.snow, snowy);
    c = shade(c, nn[0], nn[1], nn[2], 0.3, 0.95);
    c = jitter(c, rng, 0.05);
    const q = quatUpTo(nn[0], nn[1], nn[2]);
    const ax = 0.8 + 0.5 * rng();
    out(x, y, -d, r * ax, r * 0.15, r * (1.8 - ax), c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], KIND.GROUND);
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// Level 1
// ---------------------------------------------------------------------------------------------

// Scale: spruces of impossible height standing among the ordinary ones.
function* giantSpruces(ctx, out, W, dLo, dHi, cell, amount) {
  for (const { i, wx0 } of cellsAround(ctx, cell, 60)) {
    const r = worldRng(ctx, 701, i, cell);
    if (r() > 0.55 * amount) continue;
    const wx = wx0 + r() * cell, d = dLo + r() * (dHi - dLo);
    const s = surface(W, wx, d);
    if (s.t === T.WATER) continue;
    const H = (d * 0.25 + 60) * (1 + 1.5 * r()) * amount;
    // (in turns, as the ordinary spruces: without beatKinds' raised rule an untagged one keeps still)
    yield* spruce(ctx, withMove(out, grove(groveFor(spruce, i))), wx - ctx.x0, d, { rng: r, height: H, width: H * 0.22, y: s.y - 1, n: Math.round(500 * Math.sqrt(out.density)), kind: KIND.SURREAL });
  }
}
// Topology: islands of forest floating over the land.
function* forestIslands(ctx, out, W, cell, dLo, dHi, hLo, hHi, rLo, rHi, amount, salt) {
  for (const { i, wx0 } of cellsAround(ctx, cell, rHi * 1.3)) {
    const r = worldRng(ctx, 711, salt, i);
    if (r() > 0.75 * amount) continue;
    const d = dLo + r() * (dHi - dLo), wx = wx0 + r() * cell;
    const rad = rLo + r() * (rHi - rLo);
    const y = W.H(wx, d) + hLo + r() * (hHi - hLo) * amount;
    const n = Math.round(380 * Math.sqrt(out.density));
    yield* floatingIsland(ctx, out, wx - ctx.x0, y, d, rad, { rng: r, n, trees: 0, top: [0.2, 0.28, 0.12], earth: [0.24, 0.2, 0.16], chalk: [0.42, 0.42, 0.4] });
    const nt = 5 + Math.floor(r() * 6);
    for (let t = 0; t < nt; t++) {
      const a = (t / nt) * Math.PI * 2 + r(), rr = Math.sqrt(r()) * rad * 0.75;
      const H = rad * (0.35 + 0.25 * r());
      yield* spruce(ctx, withMove(out, grove(groveFor(spruce, t))), wx - ctx.x0 + Math.cos(a) * rr, d + Math.sin(a) * rr * 0.7, { rng: r, height: H, y: y - 0.1, n: Math.round(60 * Math.sqrt(out.density)), kind: KIND.SURREAL });
    }
  }
}
// Topology: a lake standing on its edge like a wall: water turned upright, sky in its upper part,
// the forest reflected along its foot, the wind lanes now vertical.
function* uprightLake(ctx, out, W, amount) {
  const cell = 3200;
  for (const { i, wx0 } of cellsAround(ctx, cell, 400)) {
    const r = worldRng(ctx, 721, i);
    if (r() > 0.6 * amount) continue;
    const wx = wx0 + r() * cell, d = 700 + r() * 1200;
    const w = 220 + 260 * r(), h = 120 + 140 * r() * amount;
    const base = W.H(wx, d) - 4;
    const n = Math.round(1600 * Math.sqrt(out.density));
    const s = Math.sqrt((w * h) / n) * 1.1;
    const salt = i & 0xffff;
    for (let k = 0; k < n; k++) {
      const u = r(), v = r();
      const xx = wx + (u - 0.5) * w * (1 - 0.15 * Math.pow(v, 2) * Math.abs(u - 0.5) * 4);
      const yy = base + v * h;
      const refl = smooth(0.32, 0.22, v + 0.05 * (noise1(xx / 9, salt) - 0.5));
      let c = mix3(C.waterDeep, C.waterSky, v);
      c = mix3(c, C.waterRefl, refl * 0.85);
      c = mix3(c, C.waterStreak, smooth(0.82, 0.92, noise2(xx / (1.5 + 0.012 * d), yy / 60, salt)) * 0.6);
      c = jitter(c, r, 0.03);
      out(xx - ctx.x0, yy, -d, s, s * 1.3, s * 0.08, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.SURREAL);
      if (out.due()) yield;
    }
  }
}
// Logic: the same red cabin by the line every 430 m in repeating stretches, each copy a little more
// wrong (roof drifting blue, turning, growing).
function* repeatingCabin(ctx, out, W, logic) {
  const P = 430;
  for (const { i, wx0 } of cellsAround(ctx, P, 20)) {
    if (noise1(wx0 / 4000, W.ws + 731) > 0.3 + logic) continue;
    const d = 58, wx = wx0 + P * 0.5;
    const s = surface(W, wx, d);
    if (s.t === T.WATER) continue;
    const wrong = (((i % 5) + 5) % 5) / 4;
    const rng = worldRng(ctx, 732);                    // the same design every time
    yield* cabin(ctx, buildingOut(out, wx, d), W, wx, d, rng, { wall: CABIN_WALLS[0], roof: mix3([0.16, 0.15, 0.14], [0.15, 0.25, 0.45], wrong * logic * 2), yaw: wrong * 0.5 * logic, scale: 1 + 0.15 * wrong, kind: KIND.SURREAL, y: s.y });
    yield* birch(ctx, withMove(out, grove(groveFor(birch, i))), wx - ctx.x0 - 9, d + 3, { rng: worldRng(ctx, 733), height: 11 * (1 + wrong * logic), y: s.y, kind: KIND.SURREAL });
  }
}

export const pinewoodBiome = {
  name: 'pinewood',
  palette: PAL,
  // More relief than the default: rolling near ground with hollows that hold the lakes, forested
  // hill ridges in the mid band, and high mountains far off.
  terrain: TERRAIN,
  hazeDist: 7000,
  // Only what is tagged answers the beat, and lights. Without this list everything above eye level
  // swelled on every kick together: the far mountains and the hills (land), the pylons and the
  // masts, under the trees' turns. The trees, the junipers and the buildings carry grove groups, the
  // fireweed chorus groups, the animals MOVE.FLASH, and the forest mass and the far trees MOVE.STILL.
  beatKinds: [KIND.BUILDING, KIND.LIGHT],
  generators: { trackside, near, mid, far },
};

// for scripts that inspect the layout
//   _debug.layout('7', 0, 20000) -> { lakes, cabins, sites, cuttings, sidings, pylons, wildlife }: world x and
//   distance of things worth a pass strip (scripts/pass-strip.mjs)
function debugLayout(seedStr, x0, x1) {
  const terrain = makeTerrain(hashString(String(seedStr)), TERRAIN);
  const W = world({ terrain });
  const res = { lakes: [], cabins: [], sites: [], cuttings: [], sidings: [], pylons: [], wildlife: [], raptors: [] };
  for (let i = Math.floor(x0 / BIRD_CELL); i <= Math.floor(x1 / BIRD_CELL); i++) {
    const b = raptorAt(W, i);
    if (b && b.wx >= x0 && b.wx <= x1) res.raptors.push({ type: b.type, at: b.at, x: b.wx, d: Math.round(b.d), y: +b.y.toFixed(1), dir: b.dir, juv: !!b.juv });
  }
  for (const kind in WILD) {
    for (let i = Math.floor(x0 / WILD[kind].cell); i <= Math.floor(x1 / WILD[kind].cell); i++) {
      const g = wildGroup(W, kind, i);
      if (g && g.wx >= x0 && g.wx <= x1) res.wildlife.push({ kind, at: g.at, x: Math.round(g.wx), d: Math.round(g.d), n: g.list.length, list: g.list });
    }
  }
  for (let f = 0; f < 2; f++) {
    const c = LAKE_FAMS[f].cell;
    for (let i = Math.floor(x0 / c); i <= Math.floor(x1 / c); i++) {
      const lk = lakeIn(W, f, i);
      if (!lk) continue;
      res.lakes.push({ x: Math.round(lk.cx), d: Math.round(lk.dc), rx: Math.round(lk.rx), rd: Math.round(lk.rd) });
      if (lk.cabin < 0.55 && lk.dc < 600) {
        const wx = lk.cx + (lk.cabinU - 0.5) * lk.rx * 0.9, sd = farShore(W, lk, wx);
        if (sd != null) res.cabins.push({ x: Math.round(wx), d: Math.round(sd + 7), jetty: { x: Math.round(wx + 3), d: Math.round(sd - 5) } });
      }
    }
  }
  for (let i = Math.floor(x0 / SCELL); i <= Math.floor(x1 / SCELL); i++) { const s = site(W, i); if (s) res.sites.push({ x: Math.round(s.cx), d: Math.round(s.dc), mill: s.mill }); }
  for (let i = Math.floor(x0 / RCELL); i <= Math.floor(x1 / RCELL); i++) { const c = cutting(W, i); if (c) res.cuttings.push({ x0: Math.round(c.x0), x1: Math.round(c.x1), h: +c.h.toFixed(1) }); }
  for (let i = Math.floor(x0 / LCELL); i <= Math.floor(x1 / LCELL); i++) { const s = siding(W, i); if (s) res.sidings.push({ x0: Math.round(s.x0), x1: Math.round(s.x1) }); }
  for (let i = Math.floor((x0 - 3000) / PCELL); i <= Math.floor((x1 + 3000) / PCELL); i++) {
    const L = powerLine(W, i);
    if (!L) continue;
    for (let k = 0; k < 10; k++) { const d = 60 + k * 320, wx = L.wx0 + L.slope * d; if (wx >= x0 && wx <= x1) res.pylons.push({ x: Math.round(wx), d }); }
  }
  return res;
}
export const _debug = { world, lakeIn, surface, LAKE_FAMS, TN: Object.keys(T), layout: debugLayout, props: { cabin, jetty, snowFence, boulder, pylon }, wild: { WILD, wildK, wildGroup } };
