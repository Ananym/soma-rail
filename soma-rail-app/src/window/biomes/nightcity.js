// "Nightcity": a city seen from an elevated railway at dusk and at night.
//
// The line runs on a low embankment through the inner city: a second track and the overhead line
// beside us, signals, cabinets, a palisade fence or brick parapet, now and then a platform, and the
// backs of sheds below the bank. Beyond: a street grid of terraces, flats and shops with lit
// windows, rows of street lamps with pools of light on the road, banners on the lamp posts, traffic
// signals at the junctions, street trees, parked cars, lit billboards on a few roofs, a river in
// places; then the mass of the city rising block by block to towers (coloured crown strips on some,
// steam off some roofs, cranes over the building sites), and a skyline far off with red aircraft
// lamps and coloured crowns under an orange glow. The first street, under the viaduct, carries
// traffic (streetTraffic); on the others the lit cars stand still. The river is level water with
// the far bank's lights mirrored in it (riverLights). How the city answers the music: see withMove.
// Over it all, the sky's traffic: airliners strung out on
// approach, single ones crossing high up, a helicopter with its searchlight, an airship now and
// then, searchlight beams from downtown (see "The sky over the city").
//
// How light works (see sparkPatch.js): there are no lights in the renderer. Every splat is
// multiplied by the time-of-day tint (about 0.2 at night) except colours with a channel >= 0.97,
// which keep full brightness. So surfaces get ordinary daytime colours and go dark by themselves,
// and everything that glows is KIND.LIGHT with its brightest channel pinned at 1.0 (never shaded
// or jittered: that would land it in the forbidden 0.8..0.97 band). Ground "lit" by a lamp is
// faked with faint, wide light discs over it. Lamps, pools and glows are switched on with the
// hour the chunk was built at (ctx.hour), and the share of lit windows follows it too.
//
// Layout: one pure function of the world seed. Streets parallel to the line sit at fixed
// distances (`rows`), cross streets at world-x positions (`crossX`); blocks between them hold
// buildings whose design comes from world hashes of (row, plot), so a building cut by a chunk
// border is drawn identically on both sides. Only the ground fill uses the chunk's own rng.
//
// Surreal dials (all 0 at level 0):
//   scale     towers of impossible height that thin out upward into the sky (mid and far)
//   topology  blocks of city floating over the mid band; a second city hanging upside down from the sky;
//             airliners descending a corkscrew that stands in the sky
//   logic     the same corner shop and sign repeating along the first street, each copy slightly
//             wrong; window lights that form slow waves across the facades; the airship comes as
//             three in line, each copy a little more wrong
import { hashInts, makeRng, noise1, noise2 } from '../rng.js';
import {
  KIND, MOVE, grove, makeOut, worldSeed, worldRng, worldHash, cellsAround, groundY, fillGround, detail, shade, jitter,
  mul3, mix3, smooth, clamp, lerp, broadleaf, blob, stick, overheadLine, quatPitch, quatXTo, strut, treeSplats, chorus,
  BODY, trafficBody,
} from './kit.js';

const PAL = {
  ground: [0.15, 0.15, 0.16],
  underlay: [0.16, 0.2, 0.3],      // what shows through the river's veil: the night sky as the water gives it back
  foliage: [0.13, 0.2, 0.11],
  ballast: [0.38, 0.35, 0.32],
};

// The rail shelf (both tracks) sits at this height; beyond SHELF the bank falls to street level.
const SHELF_Y = -0.3;
const SHELF = 7.4;
const CUTTING = 6;              // street level below rail: an inner-city viaduct / embankment
const TRACK2 = 3.6;             // centre of the second track
const MAST_D = 6.3;

// ---------------------------------------------------------------------------------------------
// Light colours. Brightest channel always 1.0.
// ---------------------------------------------------------------------------------------------
//
// The mid band turns the lights' hue (the biome's midHue, sparkPatch.js): each light about the grey
// axis, by up to about 100 degrees, so a near-white light hardly changes and a saturated one changes
// a lot. When three quarters of the lights were one warm orange (sodium and warm windows), the turn
// took the whole city to lime green together. So the warm windows are paler than they were (they
// lean lime a little and come back), and the city carries a share of strong colours spread round the
// wheel, each a thing a city has at night: coloured blinds and mood lights in a tenth of the lit
// windows, more shop neon and roof signs, coloured crown and corner strips on the towers, lit
// billboards, banners on the lamp posts, traffic signals. Turned, pink goes orange, cyan goes
// violet, violet goes rose, green goes teal: a wash through other colours, not one new colour.
const WARM = [[1.0, 0.84, 0.62], [1.0, 0.79, 0.55], [1.0, 0.88, 0.7], [1.0, 0.75, 0.5], [1.0, 0.82, 0.6]];
const COOL = [[0.82, 0.9, 1.0], [0.9, 0.94, 1.0], [0.62, 0.72, 1.0]];
// blinds, curtains and LED mood lights: red, violet, aqua, amber, green, magenta, blue
const TINTED = [[1.0, 0.3, 0.42], [0.62, 0.45, 1.0], [0.35, 0.88, 1.0], [1.0, 0.56, 0.22], [0.5, 1.0, 0.58], [1.0, 0.38, 0.86], [0.42, 0.6, 1.0]];
const SODIUM = [1.0, 0.62, 0.26];
const LED = [0.86, 0.92, 1.0];
const NEON = [[1.0, 0.16, 0.55], [0.18, 0.86, 1.0], [1.0, 0.32, 0.12], [0.45, 1.0, 0.4], [0.72, 0.3, 1.0], [1.0, 0.9, 0.2], [0.3, 0.45, 1.0], [1.0, 0.12, 0.22]];
const RED = [1.0, 0.07, 0.04];
const SIG = { red: [1.0, 0.1, 0.06], green: [0.2, 1.0, 0.55], amber: [1.0, 0.6, 0.1] };

function winColor(u) {
  if (u < 0.55) return WARM[Math.floor(u / 0.55 * WARM.length)];
  if (u < 0.89) return COOL[Math.floor((u - 0.55) / 0.34 * COOL.length) % COOL.length];
  return TINTED[Math.floor((u - 0.89) / 0.11 * TINTED.length) % TINTED.length];
}

// Building materials (daytime colours; they darken with the tint at night).
const BRICK = [[0.46, 0.27, 0.2], [0.52, 0.32, 0.24], [0.4, 0.25, 0.2], [0.56, 0.44, 0.34], [0.36, 0.3, 0.27]];
const RENDER = [[0.62, 0.6, 0.55], [0.55, 0.54, 0.52], [0.68, 0.64, 0.56], [0.48, 0.5, 0.52]];
const CONCRETE = [[0.5, 0.5, 0.49], [0.42, 0.43, 0.45], [0.56, 0.55, 0.52], [0.36, 0.38, 0.41], [0.3, 0.33, 0.37]];
const SLATE = [0.24, 0.25, 0.28];
const CAR = [[0.12, 0.12, 0.13], [0.5, 0.5, 0.52], [0.36, 0.1, 0.08], [0.1, 0.16, 0.3], [0.62, 0.62, 0.6], [0.2, 0.22, 0.22]];

// ---------------------------------------------------------------------------------------------
// Time of day
// ---------------------------------------------------------------------------------------------
function hourOf(ctx) { const h = ctx.hour != null ? ctx.hour : 22; return Math.round((((h % 24) + 24) % 24) * 2) / 2; }
// Share of windows lit: few at dusk, most around 22:00, fewer after one in the morning.
const LIT_CURVE = [[0, 0.5], [1, 0.38], [2, 0.26], [4, 0.12], [6, 0.12], [8, 0.05], [16, 0.04], [18, 0.12], [20, 0.26], [21, 0.45], [22, 0.6], [23, 0.58], [24, 0.5]];
function litFrac(h) {
  for (let i = 1; i < LIT_CURVE.length; i++) {
    const [h1, v1] = LIT_CURVE[i];
    if (h <= h1) { const [h0, v0] = LIT_CURVE[i - 1]; return lerp(v0, v1, (h - h0) / (h1 - h0)); }
  }
  return 0.5;
}
// 1 at night, 0 by day: street lamps, signs and the sky glow follow it.
function nightness(h) { return h >= 12 ? smooth(17.5, 19.5, h) : 1 - smooth(5.5, 7.5, h); }

// Per-chunk light state, read by every helper through `out.L`.
function lightState(ctx, out) {
  const h = hourOf(ctx);
  out.L = { hour: h, lit: litFrac(h), night: nightness(h), lamps: nightness(h) > 0.35, signs: nightness(h) > 0.2 };
  return out.L;
}

// Emit a light-source splat (always KIND.LIGHT; colour passed straight through).
function light(out, x, y, d, sx, sy, sz, c, o, mv = 0) {
  return out(x, y, -d, sx, sy, sz, c[0], c[1], c[2], o, 0, 0, 0, 1, KIND.LIGHT, mv);
}
// A glowing point with a soft halo; the core grows with distance so far lamps stay visible.
function glowPoint(out, x, y, d, c, r, halo = 0.16, hk = 4.5, mv = 0) {
  light(out, x, y, d, r, r, r, c, 1, mv);
  if (halo > 0) light(out, x, y, d + 0.05, r * hk, r * hk, r * 2, c, halo, mv);
}
// A faint pool of light lying on the ground (the road under a lamp, the pavement by a shop).
function pool(out, x, y, d, R, c, o, mv = 0) {
  light(out, x, y + 0.06, d, R, R * 0.02, R * 0.8, c, o, mv);
}
// An out that tags every splat it is given without a class of its own with one motion class (as
// autumn.js): grove(g) for a tree or a crane, MOVE.STILL for a rigid thing. Cached per out and class.
const moveOuts = new WeakMap();
function withMove(out, move) {
  let byMove = moveOuts.get(out);
  if (!byMove) { byMove = new Map(); moveOuts.set(out, byMove); }
  let m = byMove.get(move);
  if (m) return m;
  m = (x, y, z, sx, sy, sz, r, g, b, o = 1, qx = 0, qy = 0, qz = 0, qw = 1, kind = KIND.OTHER, mv = 0) => out(x, y, z, sx, sy, sz, r, g, b, o, qx, qy, qz, qw, kind, mv || move);
  m.q = (x, y, z, sx, sy, sz, c, o, q, k) => m(x, y, z, sx, sy, sz, c[0], c[1], c[2], o, q ? q[0] : 0, q ? q[1] : 0, q ? q[2] : 0, q ? q[3] : 1, k);
  m.due = out.due; m.left = out.left; m.density = out.density; m.detailK = out.detailK; m.ctx = out.ctx; m.L = out.L;
  Object.defineProperty(m, 'n', { get: () => out.n });
  Object.defineProperty(m, 'limit', { get: () => out.limit, set: (v) => { out.limit = v; } });
  byMove.set(move, m);
  return m;
}
// The beat, for a city of lights (the biome sets lightsOnKick and an empty beatKinds):
// - every light takes the kick: all swell a little together, and two blocks in five, a different lot
//   each time, flare much brighter (lightDeep: a stretch of plain terraces was all but still without it);
// - the lamps strung along the streets, the river and the platforms chase (MOVE.CHASE): a wave of
//   light running along the line at the tempo, which the cross-street columns take as it passes;
// - trees (street, park and bank) and the tower cranes answer the kick in turns (grove pairs two
//   apart, neighbours alternating: street trees 0 / 2, park and bank trees 1 / 3, cranes any);
// - signs answer the hats in turns (chorus groups, one to a sign): shop fascias, roof signs, the
//   pictures on the billboards, the coloured crowns of the towers; a tower's corner strips are
//   dealt the groups by height, so their lit part jumps along them;
// - the first street carries traffic (MOVE.TRAFFIC: see streetTraffic);
// - the river's lamps and their images in the water chase together; glints on the water take the kick;
// - steam from the roofs billows on its own clock (MOVE.VAPOUR), banners on the lamp posts
//   flutter (MOVE.FLAG), and the sky's traffic drifts by;
// - the mid band (vocals, melody) turns the lights' hue (midHue).
// The buildings themselves keep still (beatKinds is empty, so nothing above eye level swells in
// unison any more). Mid-band buildings in grove groups were tried and dropped: at the peak a
// facade swelled and rose past its own lit windows (which as lights do not hop), so blocks read
// as bulging and jumping, not as the city breathing; the glow a grove adds to a dark wall hardly
// shows at night. Rigid things (cars, billboard frames, the craft in the sky) are MOVE.STILL.

// ---------------------------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------------------------
const CW = 96;              // cross-street spacing, metres of world x
const layouts = new Map();
function layout(ctx) {
  const ws = worldSeed(ctx);
  let L = layouts.get(ws);
  if (L) return L;
  const r = makeRng(hashInts(ws, 901));
  // Streets parallel to the line. Row k is the block between street k and street k + 1.
  const rows = [];
  let D = 40;                 // the first street runs just beyond the trackside band
  while (D < 3600) {
    const w = D < 300 ? 8 + 3 * r() : 12 + 0.004 * D;
    rows.push({ D, w, art: D > 120 && r() < (D < 300 ? 0.25 : 0.32), led: r() < 0.5, trees: r() < (rows.length ? 0.4 : 0.3) });
    D += D < 300 ? 44 + 30 * r() : (60 + 0.05 * D) * (0.7 + 0.6 * r());
  }
  L = { ws, rows, Ds: rows.map((q) => q.D), levels: new Map(), wet: new Map() };
  layouts.set(ws, L);
  if (layouts.size > 8) layouts.delete(layouts.keys().next().value);
  return L;
}
function rowAt(L, d) {
  const Ds = L.Ds;
  if (d < Ds[0]) return -1;
  let lo = 0, hi = Ds.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (Ds[m] <= d) lo = m; else hi = m - 1; }
  return lo;
}
// Cross street j: its world x, and whether it runs through row k (avenues, every third, always do).
function crossX(L, j) { return (j + 0.32 * ((hashInts(L.ws, 31, j) & 1023) / 1023 - 0.5)) * CW; }
function crossIn(L, k, j) { return j % 3 === 0 || (hashInts(L.ws, 33, k, j) & 255) > 64; }
function crossW(j) { return j % 3 === 0 ? 14 : 9; }
// The river: in some stretches of world x it takes the place of the rows out to RIVER_FAR. It comes
// in from the far side: a narrow cut behind the houses where the stretch begins, widening towards
// the line over a few hundred metres until only the first row (an open quay) lies between it and the
// viaduct, then narrowing away again. Its near bank steps at the cross streets (one depth per block,
// as a city's quay walls do), so no block is cut on a slant. A reach is 1 to 1.8 km long, in three
// of every five RIVER_S cells of the line. (It was a band 236..398 m out in stretches 3 to 8 km
// long, and hidden behind four rows of buildings: nobody saw it.)
const RIVER_FAR = 398, RIVER_S = 3400;
// 0 no river .. 1 the river at its widest
function riverN(L, wx) {
  const c = Math.floor(wx / RIVER_S), h = hashInts(L.ws, 5, c) >>> 0;
  if ((h & 255) > 153) return 0;
  const mid = (c + 0.3 + 0.4 * ((h >>> 8) & 255) / 255) * RIVER_S, half = 500 + 400 * ((h >>> 16) & 255) / 255;
  return 1 - smooth(half - 320, half, Math.abs(wx - mid));
}
function blockOf(L, wx) { let j = Math.floor(wx / CW); if (wx < crossX(L, j)) j--; else if (wx >= crossX(L, j + 1)) j++; return j; }
// Distance of the near bank at world x (RIVER_FAR or more: no river here).
function riverNear(L, wx) {
  const j = blockOf(L, wx);
  const t = riverN(L, (crossX(L, j) + crossX(L, j + 1)) / 2);
  if (t < 0.04) return 1e9;
  return lerp(RIVER_FAR - 36, L.rows[1].D + L.rows[1].w / 2 + 5, t);
}
function riverAt(L, wx) { return riverNear(L, wx) < RIVER_FAR; }
// The water is level: one height for a whole reach, a metre under the lowest ground of its near
// bank (the ground itself climbs 6 m from the near bank to the far one, and water painted on it
// was a slope; level, it is a plane that things can be mirrored in). So the far bank is a quay wall
// some metres high (riverLights draws it), and where the river is a narrow cut far out the near
// quay's edge hides the water, as it would.
function riverLevel(ctx, L, wx) {
  const j = blockOf(L, wx), c = Math.floor((crossX(L, j) + crossX(L, j + 1)) / 2 / RIVER_S);
  let lv = L.levels.get(c);
  if (lv === undefined) {
    lv = 1e9;
    for (let x = c * RIVER_S; x <= (c + 1) * RIVER_S; x += 40) lv = Math.min(lv, ctx.terrain.height(x, 106));
    lv -= 1;
    L.levels.set(c, lv);
  }
  return lv;
}
// A block's river, looked up once: { rn: the near bank's distance (1e9: none), lv: the water's level }
function wetBlock(ctx, L, wx) {
  const j = blockOf(L, wx);
  let B = L.wet.get(j);
  if (!B) {
    const xm = (crossX(L, j) + crossX(L, j + 1)) / 2, rn = riverNear(L, xm);
    B = { rn, lv: rn < RIVER_FAR ? riverLevel(ctx, L, xm) : 0 };
    L.wet.set(j, B);
    if (L.wet.size > 4000) L.wet.delete(L.wet.keys().next().value);
  }
  return B;
}
// An out that draws the ground fill's splats over the river as the water instead: level, a thin veil
// (broken by darker ripples drawn out along the line) over the mirror world below it and the
// underlay, the night sky as the water gives it back. Everything else passes through untouched.
function waterOut(ctx, out, L) {
  const w = (x, y, z, sx, sy, sz, r, g, b, o = 1, qx = 0, qy = 0, qz = 0, qw = 1, kind = KIND.OTHER, mv = 0) => {
    const d = -z;
    if (kind === KIND.GROUND && d > 90 && d < RIVER_FAR) {
      const wx = ctx.x0 + x, B = wetBlock(ctx, L, wx);
      if (d > B.rn) {
        const rip = noise2(wx / (6 + 0.1 * d), d / (1 + 0.03 * d), L.ws + 71);
        // (seen at this graze a disc is a fraction of a pixel high, and the renderer never draws one
        // thinner than about half a pixel: so many more overlap on the screen than on the water,
        // and the veil's opacity is divided by that, or the river is an opaque black band)
        const s = Math.max(sx, sz), thin = Math.min(1, 1158 * 0.55 * s * (EYE - B.lv) / (d * d) / 0.55);
        // one in eight, where the ripple runs: a glint, the sky's light off a wave's back (a light:
        // it takes the kick with the city's others)
        if (rip > 0.62 && (hashInts(Math.floor(wx * 7), Math.floor(d * 7)) & 7) === 0 && out.L && out.L.night > 0.3) return out(x, B.lv + 0.03, z, s * 0.5, 0.02, s * 0.1, 0.62, 0.74, 1.0, 0.22 * thin, 0, 0, 0, 1, KIND.LIGHT);
        const a = (0.01 + 0.1 * smooth(0.5, 0.8, rip)) * thin;
        return out(x, B.lv, z, s * 1.5, 0.02, s * 0.55, 0.05, 0.06, 0.09, a, 0, 0, 0, 1, KIND.GROUND);
      }
    }
    return out(x, y, z, sx, sy, sz, r, g, b, o, qx, qy, qz, qw, kind, mv);
  };
  return dress(w, out);
}
// An out that draws every light it is given a second time as its image in the water (level lv):
// the same place and distance, y' = lv - (y - lv), fainter, and drawn out downward as ripples
// draw a reflection out. A mirror image at the light's own distance is right from every place
// in the window and at every moment of a pass (the streaks that stood at the near bank slid with
// the bank, not with their lamps). A chasing lamp's image chases with it.
function withMirror(out, lv) {
  const w = (x, y, z, sx, sy, sz, r, g, b, o = 1, qx = 0, qy = 0, qz = 0, qw = 1, kind = KIND.OTHER, mv = 0) => {
    const kept = out(x, y, z, sx, sy, sz, r, g, b, o, qx, qy, qz, qw, kind, mv);
    if (kept && kind === KIND.LIGHT && o >= 0.3 && y > lv && Math.max(r, g, b) >= 0.97) {
      const d = -z, point = sx < 0.006 * d && sy < 0.006 * d, cm = (mv & 15) === MOVE.CHASE ? MOVE.CHASE : 0, yi = 2 * lv - y;
      if (!point) out(x, yi, z, sx * 1.15, sy * 1.5, sz, r, g, b, o * 0.5, 0, 0, 0, 1, KIND.LIGHT, cm);
      else {
        // a lamp's image: a bright dash and a broken streak under it, running toward the eye
        const u = Math.max(sy, 0.0035 * d), w = Math.max(sx, 0.0012 * d);
        out(x, yi - u, z, w * 1.1, u * 1.3, sz, r, g, b, o * 0.7, 0, 0, 0, 1, KIND.LIGHT, cm);
        for (let t = 1; t <= 3; t++) {
          const hh = (Math.sin(x * 12.9898 + t * 78.233) * 43758.5453) % 1;
          out(x + hh * w * 0.9, yi - u * (1.6 + 2.5 * t + hh), z, w * (1 + 0.25 * t), u * 0.8, sz, r, g, b, o * (0.5 - 0.11 * t), 0, 0, 0, 1, KIND.LIGHT, cm);
        }
      }
    }
    return kept;
  };
  return dress(w, out);
}
// (what kit emitters expect of an out, passed on to the out underneath)
function dress(m, out) {
  m.q = (x, y, z, sx, sy, sz, c, o, q, k) => m(x, y, z, sx, sy, sz, c[0], c[1], c[2], o, q ? q[0] : 0, q ? q[1] : 0, q ? q[2] : 0, q ? q[3] : 1, k);
  m.due = out.due; m.left = out.left; m.density = out.density; m.detailK = out.detailK; m.ctx = out.ctx; m.L = out.L;
  Object.defineProperty(m, 'n', { get: () => out.n });
  Object.defineProperty(m, 'limit', { get: () => out.limit, set: (v) => { out.limit = v; } });
  return m;
}
function inRiver(L, wx, d) { return d < RIVER_FAR && d > 90 && d > riverNear(L, wx); }   // (90: nearer than any bank, and no lookup)

// Districts: stretches of about DCELL metres of line, each one kind of city, so that a few different
// ones pass in a song (before, every block along the whole line drew its kind from one hat, and the
// only change was the downtown noise at 6.5 km). A block takes the district of a point up to 130 m
// either side of it, so two districts interleave by blocks where they meet; what the mid band does
// with it (how high the city stands) is blended over the border.
//   mixed       terraces, flats, shops: the city as it was
//   lowrise     terraces and small parks; the mid band low, so the far skyline and the sky show
//   highstreet  shops under flats, neon on every front, billboards
//   works       sheds, floodlit yards, a chimney: low and wide, lit white from masts
//   park        trees, path lamps, a floodlit pitch; dark, with the city standing beyond it
//   downtown    tall flats close to the line and towers crowding the mid band
const DCELL = 1150;
const DKIND = ['mixed', 'lowrise', 'highstreet', 'works', 'park', 'downtown'];
const DRISE = [0.4, 0, 0.45, 0.1, 0.15, 1];     // how high the mid band stands behind each (0..1)
function districtCell(L, c) {
  const a = (hashInts(L.ws, 41, c) >>> 0) % 6, b = (hashInts(L.ws, 41, c - 1) >>> 0) % 6;
  return a === b ? (a + 2 + ((hashInts(L.ws, 42, c) >>> 0) % 3)) % 6 : a;       // rarely the same kind twice running
}
function district(L, wx) {
  const j = Math.floor(wx / CW), off = ((hashInts(L.ws, 43, j) & 255) / 255 - 0.5) * 260;
  return DKIND[districtCell(L, Math.floor((wx + off) / DCELL))];
}
function downtown(L, wx) {
  const u = wx / DCELL - 0.5, c = Math.floor(u), f = smooth(0.3, 0.7, u - c);
  return lerp(DRISE[districtCell(L, c)], DRISE[districtCell(L, c + 1)], f);
}
// What a near block (row k, starting da out) is, by its district; u is the block's own hash.
function blockType(dist, u, da) {
  const grow = smooth(40, 300, da);
  if (dist === 'lowrise') return u < 0.72 ? 'terrace' : u < 0.84 ? 'flats' : u < 0.9 ? 'shops' : 'park';
  if (dist === 'highstreet') return u < 0.1 - 0.1 * grow ? 'terrace' : u < 0.36 ? 'flats' : u < 0.93 ? 'shops' : u < 0.96 ? 'yard' : 'park';
  if (dist === 'works') return u < 0.08 ? 'terrace' : u < 0.16 ? 'flats' : u < 0.22 ? 'shops' : u < 0.52 ? 'yard' : u < 0.95 ? 'sheds' : 'park';
  if (dist === 'park') return u < 0.56 ? 'park' : u < 0.72 ? 'pitch' : u < 0.86 ? 'terrace' : u < 0.95 ? 'flats' : 'shops';
  if (dist === 'downtown') return u < 0.66 ? 'flats' : u < 0.93 ? 'shops' : u < 0.96 ? 'yard' : 'park';
  // the first rows stay low (terraces, yards, sheds) so the eye on the viaduct sees over them
  return u < 0.55 - 0.4 * grow ? 'terrace' : u < 0.78 ? 'flats' : u < 0.9 ? 'shops' : u < 0.96 ? 'yard' : 'park';
}

// What the ground is at a world point: road, pavement, yard, garden, water.
function groundColor(L, wx, d, rng) {
  if (inRiver(L, wx, d)) return jitter([0.06, 0.08, 0.1], rng, 0.1);
  const k = rowAt(L, d);
  let c;
  if (k < 0) c = [0.27, 0.26, 0.24];
  else {
    const q = L.rows[k];
    const dd = d - q.D;
    const next = k + 1 < L.rows.length ? L.rows[k + 1].D : 1e9;
    const j = Math.round(wx / CW);
    const xs = Math.abs(wx - crossX(L, j));
    const cw = crossW(j);
    if (dd < q.w / 2 || next - d < L.rows[Math.min(k + 1, L.rows.length - 1)].w / 2) c = [0.17, 0.17, 0.18];   // carriageway
    else if (dd < q.w / 2 + 3 || next - d < 5) c = [0.37, 0.36, 0.34];                                            // pavement
    else if (xs < cw / 2 && crossIn(L, k, j)) c = [0.18, 0.18, 0.19];
    else if (xs < cw / 2 + 3 && crossIn(L, k, j)) c = [0.37, 0.36, 0.34];
    else {
      // block interior: yards and gardens
      const g = noise2(wx / 40, d / 40, L.ws + 3);
      c = g > 0.6 && d < 1500 ? [0.15, 0.22, 0.12] : [0.3, 0.29, 0.27];
    }
  }
  if (d > 600) c = mix3(c, [0.25, 0.25, 0.25], smooth(600, 2500, d) * 0.6);
  return jitter(c, rng, 0.08);
}

// ---------------------------------------------------------------------------------------------
// Props (candidates for the kit)
// ---------------------------------------------------------------------------------------------

// A box building with a grid of windows, some lit, front facing the track.
//   x, d: centre of the footprint; the front face is at d - dep/2.
//   o: { w, dep, h, id (world-hash integer), wall, glass, lit (0..1 share of lit windows), floorH,
//        bayW, roofH (pitched roof, 0 = flat), ends (draw side walls), shop ({ neon, color }),
//        pattern(gx, gy, nx, ny) -> bool|null (overrides the lit test), k (detail factor),
//        y (base height), kind, lightKind }
// Far away the window grid is merged into cells several windows wide so the lights stay readable.
export function* cityBlock(ctx, out, x, d, o) {
  const w = o.w, dep = o.dep, h = o.h, id = o.id | 0;
  const L = out.L || lightState(ctx, out);
  const r = makeRng(hashInts(id, 7));
  const kind = o.kind != null ? o.kind : KIND.BUILDING;
  const fh = o.floorH || 3.1, bw = o.bayW || 2.7;
  const s = Math.max(o.minS || 0.14, detail(out, d, o.k || 1.1));
  const base = o.y != null ? o.y : Math.min(groundY(ctx, x - w / 2, d - dep / 2), groundY(ctx, x + w / 2, d - dep / 2)) - 0.3;
  const H = h + 0.3;
  const df = d - dep / 2;
  const wall = jitter(o.wall, r, 0.06);
  const front = shade(wall, 0, 0, 1, 0.66, 0.4);
  const glass = o.glass || [0.11, 0.12, 0.14];
  const lit = o.lit != null ? o.lit : L.lit;
  // o.fade: the building thins out as it rises (the impossible towers vanishing into the sky)
  const fadeAt = o.fade ? (yy) => 1 - smooth(0.3, 1, (yy - base) / H) : () => 1;
  // walls: a jittered grid of flat splats, coarser on the sides
  const p = s * 1.6;
  const ends = o.ends !== false;
  // The top. The eye is below the roof of every tall building, so what it sees of the roof is the
  // top edge against the night sky. Where the wall splats just stopped, that edge was a row of soft
  // jittered bumps a whole splat pitch deep (with needles at the corners, where the coarser side
  // walls stood higher), lit windows ran right up into it, and against the dark sky the tower
  // read as open at the top. So a flat roof above the eye gets a parapet: a solid darker band,
  // drawn first, on the front and both sides, thicker than half the coarsest wall pitch; the walls
  // stop under it with a flattened top row whose tail ends inside it, and the windows stop below.
  const capped = !(o.roofH > 0) && !o.fade && base + H >= 2.4;
  const T = capped ? Math.min(0.3 * H, Math.max(0.45 * p * (ends ? 1.4 : 1), 1.6 * d / 1158, 0.3)) : 0;
  const Hw = H - T;
  if (capped) {
    const capFace = (x0, d0, U, alongX, col) => {
      const ov = Math.min(0.2, T * 0.2), UU = U + 2 * ov;
      // one row of long flat splats, overlapping (centres at most 1.5 radii apart); its edges are
      // under half the band deep, far crisper than the wall rows it closes. The end splats sit a
      // radius in from the corners, or their tails stick out past the walls like eaves.
      const n = Math.max(2, Math.ceil(UU / Math.min(1.1 * p, T * 4))), su = (UU / n) * 0.66, sv = T * 0.42;
      const c = mul3(col, 0.8);
      for (let i = 0; i < n; i++) {
        const u = -ov + su + i * (UU - 2 * su) / (n - 1), yy = base + Hw + T * 0.4;   // reaching a little down over the walls' top row
        if (alongX) out(x0 + u, yy, -(d0 - 0.08), su, sv, s * 0.12, c[0], c[1], c[2], 1, 0, 0, 0, 1, kind);
        else out(x0, yy, -(d0 + u), s * 0.12, sv, su, c[0], c[1], c[2], 1, 0, 0, 0, 1, kind);
      }
    };
    capFace(x - w / 2, df, w, true, front);
    // the sides too, where they are more than one splat deep (a narrower side is a single column
    // whose level top row ends under the front band)
    if (ends && dep >= 2.8 * p) {
      capFace(x - w / 2 - 0.08, df, dep, false, shade(wall, -1, 0, 0.3, 0.6, 0.4));
      capFace(x + w / 2 + 0.08, df, dep, false, shade(wall, 1, 0, 0.3, 0.6, 0.4));
    }
    if (out.due()) yield;
  }
  const wallFace = function* (x0, d0, U, alongX, col, pk) {
    const pp = p * pk;
    const nu = Math.max(1, Math.round(U / pp)), nv = Math.max(1, Math.round(Hw / pp));
    const su = (U / nu) * 0.64, sv = (Hw / nv) * 0.64;
    for (let i = 0; i < nu; i++) {
      const a = (i + 0.5 + (r() - 0.5) * 0.25) / nu;
      for (let j = 0; j < nv; j++) {
        let b = (j + 0.5 + (r() - 0.5) * 0.25) / nv, sy = sv;
        if (capped && j === nv - 1) { b = (j + 0.5) / nv; sy = sv * 0.7; }   // the top row: level, and its tail ends under the parapet
        const c = mul3(col, 0.92 + 0.12 * b + 0.06 * (r() - 0.5));
        const yy = base + b * Hw;
        const f = fadeAt(yy);
        if (f < 0.03) continue;
        if (alongX) out(x0 + a * U, yy, -d0, su, sy, s * 0.1, c[0], c[1], c[2], f, 0, 0, 0, 1, kind);
        else out(x0, yy, -(d0 + a * U), s * 0.1, sy, su, c[0], c[1], c[2], f, 0, 0, 0, 1, kind);
        if (out.due()) yield;
      }
    }
  };
  yield* wallFace(x - w / 2, df, w, true, front, 1);
  if (ends) {
    yield* wallFace(x - w / 2, df, dep, false, shade(wall, -1, 0, 0.3, 0.6, 0.4), 1.4);
    yield* wallFace(x + w / 2, df, dep, false, shade(wall, 1, 0, 0.3, 0.6, 0.4), 1.4);
  }
  // a block floating above the eye shows its underside: close it with a soffit
  if (o.y != null && base > EYE + 1) {
    const sr = makeRng(hashInts(id, 11));
    const pr = p * 1.3;
    const nu = Math.max(1, Math.round(w / pr)), nv = Math.max(1, Math.round(dep / pr));
    const sc = shade(o.wall, 0, -1, 0.2, 0.5, 0.3);
    for (let i = 0; i < nu; i++) {
      for (let j = 0; j < nv; j++) {
        const c = mul3(sc, 0.75 + 0.15 * sr());
        out(x - w / 2 + (i + 0.5) * w / nu, base + 0.05, -(df + (j + 0.5) * dep / nv), w / nu * 0.66, s * 0.1, dep / nv * 0.66, c[0], c[1], c[2], 1, 0, 0, 0, 1, kind);
        if (out.due()) yield;
      }
    }
  }
  // a flat roof is only drawn where the eye (2.6 m above rail level) can look down on it
  if (!(o.roofH > 0) && base + H < 2.4) {
    const roofC = shade(o.roofColor || [0.34, 0.34, 0.35], 0, 1, 0.2, 0.6, 0.4);
    const pr = p * 1.3;
    const nu = Math.max(1, Math.round(w / pr)), nv = Math.max(1, Math.round(dep / pr));
    for (let i = 0; i < nu; i++) {
      for (let j = 0; j < nv; j++) {
        const c = mul3(roofC, 0.9 + 0.15 * r());
        out(x - w / 2 + (i + 0.5) * w / nu, base + H, -(df + (j + 0.5) * dep / nv), w / nu * 0.64, s * 0.1, dep / nv * 0.64, c[0], c[1], c[2], 1, 0, 0, 0, 1, kind);
        if (out.due()) yield;
      }
    }
  }
  // pitched roof: the front slope, seen from below as a dark band above the eaves
  if (o.roofH > 0) {
    const rh = o.roofH, pitch = Math.atan2(rh, dep / 2), sl = Math.hypot(rh, dep / 2);
    const q = quatPitch(-(Math.PI / 2 - pitch));
    const roofC = shade(o.roof || SLATE, 0, Math.cos(pitch), Math.sin(pitch), 0.6, 0.45);
    const nu = Math.max(1, Math.round((w + 0.6) / p)), nv = Math.max(1, Math.round(sl / p));
    for (let i = 0; i < nu; i++) {
      for (let j = 0; j < nv; j++) {
        const a = (i + 0.5) / nu, b = (j + 0.5) / nv;
        const c = mul3(roofC, 0.92 + 0.12 * r());
        out.q(x - w / 2 - 0.3 + a * (w + 0.6), base + H + b * rh, -(df - 0.2 + b * dep / 2), (w + 0.6) / nu * 0.64, sl / nv * 0.64, s * 0.1, c, 1, q, kind);
        if (out.due()) yield;
      }
    }
    // chimney stacks on the party walls
    if (o.party) {
      for (let px = x - w / 2 + o.party; px < x + w / 2 - 1; px += o.party) {
        const cc = shade(wall, 0, 0.2, 1, 0.6, 0.4);
        const cs = Math.max(0.3, s);
        for (let t = 0; t < 3; t++) out(px, base + H + rh * 0.75 + t * 0.4, -(df + dep * 0.36), cs, 0.28, cs, cc[0], cc[1], cc[2], 1, 0, 0, 0, 1, kind);
      }
    }
  }
  // windows
  const shopH = o.shop ? 4.2 : 0.9;
  const agX = Math.max(1, Math.ceil((s * 1.3) / bw)), agY = Math.max(1, Math.ceil((s * 1.3) / fh));
  // under a parapet the top floor of windows stops below it: a single window reaches 0.7 m above
  // its floor's middle, a merged cell almost to the top of the grid. A floor that cleared the top
  // before keeps its windows.
  const nf0 = Math.floor((h - shopH) / fh + 0.25);
  const nf = Math.max(1, capped ? Math.min(nf0, Math.floor(agY === 1 ? (Hw - shopH - 0.8) / fh + 0.5 : (Hw - shopH - 0.2) / fh)) : nf0), nb = Math.max(1, Math.floor(w / bw));
  const nx = Math.ceil(nb / agX), ny = Math.ceil(nf / agY);
  const cw = w / nx, ch = (nf * fh) / ny;
  const single = agX === 1 && agY === 1;
  const wrx = single ? Math.min(0.3, cw * 0.14) : cw * 0.24, wry = single ? Math.min(0.3, fh * 0.1) : ch * 0.22;
  const zf = df - 0.06;
  const winFace = function* (side) {
    // side 0: front; -1/+1: the side walls (fewer, dimmer windows)
    const U = side ? dep : w;
    const n = side ? Math.max(1, Math.floor(dep / (bw * agX))) : nx;
    const cu = U / n;
    for (let gx = 0; gx < n; gx++) {
      for (let gy = 0; gy < ny; gy++) {
        const hh = hashInts(id, side + 5, gx, gy);
        const u = (hh & 65535) / 65536, u2 = (hh >>> 16) / 65536;
        let on = o.pattern && (id % 3) === 0 ? o.pattern(gx, gy, n, ny, side) : null;   // one building in three
        if (on == null) on = u < lit * (side ? 0.7 : 1);
        const yy = base + shopH + (gy + 0.5) * ch;
        const along = (gx + 0.5) * cu;
        if (on) {
          const c = winColor(u2);
          const op = (single ? 0.75 + 0.25 * u2 : 0.8) * fadeAt(yy);
          // near windows are two panes stacked, so they read as upright rectangles, not dots
          if (side === 0 && single) { light(out, x - w / 2 + along, yy - wry * 1.1, zf, wrx, wry, 0.05, c, op); light(out, x - w / 2 + along, yy + wry * 1.1, zf, wrx, wry, 0.05, c, op); }
          else if (side === 0) light(out, x - w / 2 + along, yy, zf, wrx, wry, 0.05, c, op);
          else light(out, x + side * (w / 2 + 0.06), yy, df + along, 0.05, wry, wrx, c, op * 0.85);
        } else if (single && side === 0 && o.dark !== false) {
          out(x - w / 2 + along, yy, -zf, wrx, wry * 2, 0.05, glass[0], glass[1], glass[2], 1, 0, 0, 0, 1, kind);
        }
        if (out.due()) yield;
      }
    }
  };
  yield* winFace(0);
  if (ends && o.sideWindows !== false) { yield* winFace(-1); yield* winFace(1); }
  if (o.shop) yield* shopFront(ctx, out, x, df, base, w, id, o.shop);
}

// A shop front on the ground floor: a lit display window, a fascia sign (neon at night) and a pool
// of light on the pavement. df = front face distance, base = ground height there.
export function* shopFront(ctx, out, x, df, base, w, id, shop) {
  const L = out.L || lightState(ctx, out);
  const r = makeRng(hashInts(id, 41));
  const open = r() < 0.75;
  const glassC = [0.16, 0.18, 0.2];
  const sw = w * (0.55 + 0.3 * r());
  const n = Math.max(2, Math.round(sw / 1.6));
  const sc = shop.window || (r() < 0.6 ? [1.0, 0.9, 0.74] : [0.88, 0.94, 1.0]);
  for (let i = 0; i < n; i++) {
    const px = x - sw / 2 + (i + 0.5) * sw / n;
    if (L.signs && open) light(out, px, base + 1.6, df - 0.08, sw / n * 0.55, 0.85, 0.05, sc, 0.85);
    else out(px, base + 1.6, -(df - 0.08), sw / n * 0.55, 0.85, 0.05, glassC[0], glassC[1], glassC[2], 1, 0, 0, 0, 1, KIND.BUILDING);
  }
  if (L.signs && open) pool(out, x, base + 0.3, df - 2.5, Math.max(2.5, sw * 0.4), sc, 0.12);
  // the fascia: a band of colour, glowing neon letters at night
  const nc = shop.color || NEON[Math.floor(r() * NEON.length)];
  const fw = Math.min(w * 0.8, sw * (0.7 + 0.3 * r()));
  const ny = base + 3.4;
  const ln = Math.max(3, Math.round(fw / 0.45));
  const lit = L.signs && shop.neon !== false;
  for (let i = 0; i < ln; i++) {
    if (shop.gaps && shop.gaps(i, ln)) continue;
    const px = x - fw / 2 + (i + 0.5) * fw / ln;
    const wob = 0.12 * Math.sin(i * 2.1 + id);
    if (lit) light(out, px, ny + wob, df - 0.12, fw / ln * 0.7, 0.22, 0.05, nc, 0.95, chorus(id & 7));   // overlapping, so the letters read as a line of neon, not beads (a sign is one chorus group: see withMove)
    else out(px, ny, -(df - 0.12), fw / ln * 0.55, 0.3, 0.05, nc[0] * 0.6, nc[1] * 0.6, nc[2] * 0.6, 1, 0, 0, 0, 1, KIND.BUILDING);
  }
  if (lit) light(out, x, ny, df - 0.2, fw * 0.6, 0.9, 0.3, nc, 0.12);    // the glow on the wall round it
  if (out.due()) yield;
}

// A street lamp: pole, head, halo and the pool it throws on the road. tx/td: direction to the road.
export function* streetLamp(ctx, out, x, d, o = {}) {
  const L = out.L || lightState(ctx, out);
  const H = o.h || 8, c = o.color || SODIUM;
  const y0 = o.y != null ? o.y : groundY(ctx, x, d);
  const near = d < 320, mv = o.chase === false ? MOVE.NONE : MOVE.CHASE;
  if (near) yield* stick(ctx, out, x, y0, d, H, Math.max(0.07, detail(out, d, 0.5)), { color: [0.3, 0.31, 0.32], kind: KIND.OTHER, n: Math.max(2, Math.round(H / Math.max(0.6, detail(out, d, 1.5)))) });
  const hx = x + (o.dx || 0), hd = d + (o.dd || 0);
  if (!L.lamps) { out(hx, y0 + H, -hd, 0.35, 0.12, 0.2, 0.3, 0.3, 0.3, 1, 0, 0, 0, 1, KIND.OTHER); return; }
  const rc = Math.max(0.16, 0.0016 * d / Math.sqrt(Math.min(1, out.density)));
  // far lamps drop their halo at small budgets (the core alone still reads as a dot)
  glowPoint(out, hx, y0 + H - 0.1, hd, c, rc, near ? 0.15 : out.density < 0.5 ? 0 : 0.11, near ? 6 : 4, mv);
  if (o.pool !== false) {
    const R = o.R || H * 0.85;
    pool(out, hx, y0, hd, R, c, 0.16, mv);
    pool(out, hx, y0, hd, R * 0.45, c, 0.2, mv);
  }
  if (out.due()) yield;
}

// A car: a dark body and cabin; `lights` 1 shows head and tail lights (traffic), 0 none (parked).
export function* car(ctx, out, x, d, color, dir = 1, lights = 0) {
  const y = groundY(ctx, x, d);
  const c = shade(color, 0, 0.5, 1, 0.6, 0.45);
  out(x, y + 0.6, -d, 2.0, 0.42, 0.85, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER, MOVE.STILL);
  out(x - dir * 0.25, y + 1.18, -d, 1.15, 0.3, 0.72, 0.1, 0.11, 0.13, 1, 0, 0, 0, 1, KIND.OTHER, MOVE.STILL);
  if (lights) {
    glowPoint(out, x + dir * 2.05, y + 0.72, d - 0.6, [1.0, 0.95, 0.82], 0.13, 0.3, 5);
    glowPoint(out, x - dir * 2.05, y + 0.78, d - 0.6, RED, 0.11, 0.25, 4);
  }
  if (out.due()) yield;
}

// A city tree, for the dark: a plane or a lime as a street lamp shows it. A trunk that forks into
// limbs, and a crown of separate lobes of leaves (each a dark heart under small leaf strokes), so
// the outline against the lit street and the sky is lumpy, with gaps the limbs show in. There is no
// sun here: the leaves are lit from below and from the street side by the lamps (lit: 0..1, how
// much lamp there is), a warm rim on the underside of each lobe, the tops left dark. (Kit
// broadleaf at night was a black ball on a stick.) Every splat goes to `o`, the tree's grove out.
function* cityTree(ctx, o, x, d, H, r, lit = 1) {
  const y0 = groundY(ctx, x, d) - 0.2, W = H * (0.6 + 0.2 * r()), trunkH = H * (0.34 + 0.08 * r());
  const tr = Math.max(0.14, H * 0.02, 0.0007 * d), K = KIND.TREE;
  const bark = mix3([0.26, 0.23, 0.19], [0.62, 0.5, 0.3], 0.55 * lit), leaf = [0.11, 0.17, 0.09], warm = [0.66, 0.6, 0.24];
  const n = clamp(Math.round(treeSplats(o, d, W) * 0.9), 18, 150), nl = n < 40 ? 3 : 5 + Math.floor(r() * 2);
  strut(o, x, y0, -d, x, y0 + trunkH, -d, tr, bark, 2, 1, K);
  const per = Math.max(4, Math.floor((n - 2 - nl) / nl)), a0 = r() * 6.28;
  for (let i = 0; i < nl; i++) {
    // one lobe on top, the rest in a ring round and below it
    const top = i === 0, a = a0 + i * 6.283 / (nl - 1) + 0.5 * (r() - 0.5);
    const lr = W * (top ? 0.3 : 0.22 + 0.08 * r());
    const lx = top ? (r() - 0.5) * W * 0.12 : Math.cos(a) * W * 0.33, lz = top ? 0 : Math.sin(a) * W * 0.26;
    const ly = y0 + (top ? H - lr * 0.85 : trunkH + (H - trunkH) * (0.3 + 0.3 * r()));
    // the limb to it, lit along its underside
    strut(o, x, y0 + trunkH * 0.92, -d, x + lx * 0.8, ly - lr * 0.3, -(d + lz * 0.8), tr * 0.6, bark, 1, 1, K);
    o(x + lx, ly, -(d + lz), lr * 0.5, lr * 0.45, lr * 0.5, leaf[0] * 0.55, leaf[1] * 0.55, leaf[2] * 0.55, 1, 0, 0, 0, 1, K);
    const ss = Math.max(lr * 0.24, Math.min(lr * 0.4, 1.5 * lr / Math.sqrt(per)));
    for (let k = 0; k < per; k++) {
      let ux = r() * 2 - 1, uy = r() * 2 - 1, uz = r() * 2 - 1;
      const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
      if (uz < -0.2 && r() < 0.6) uz = -uz;                    // more of them on the window's side
      // lamp light: the underside and the side toward the street; the top keeps the night
      const lk = lit * smooth(0.25, -0.75, uy) * (0.45 + 0.55 * smooth(-0.4, 0.6, uz)) * (0.6 + 0.4 * r());
      const c = mix3(mul3(leaf, 0.7 + 0.5 * r() + 0.25 * uy), warm, lk);
      o(x + lx + ux * lr * 0.82, ly + uy * lr * 0.72, -(d + lz - uz * lr * 0.8), ss * (0.8 + 0.5 * r()), ss * 0.62, ss, c[0], c[1], c[2], 1, 0, 0, 0, 1, K);
    }
    if (o.due()) yield;
  }
}

// A tower crane: lattice mast, jib along the track, red lamps at the top and the jib tip.
// Built of thin kit struts with members on every face (as pinewood's pylon): it used to be a stack
// of round blobs with a row of fat beads for the jib, a yellow fuzz from either side.
// g: the crane's grove group (every piece of steel answers the kick with it; the red lamps keep
// the lights' own pulse). The pieces lift by a share of their own size, but 400 m out and more the
// difference between the cab and a strut is under a pixel, so the crane stays whole.
export function* crane(ctx, out, x, d, H, jib, rng, g = null) {
  const L = out.L || lightState(ctx, out);
  const lamps = out;
  if (g != null) out = withMove(out, grove(g));
  const y0 = groundY(ctx, x, d);
  const col = [0.62, 0.5, 0.2], dark = [0.3, 0.29, 0.27];
  const r = Math.max(0.07, 0.0005 * d), rb = r * 0.7;
  const a = 0.9;                                  // half-width of the mast
  const z = -d, K = KIND.OTHER;
  const seg = (len) => Math.max(1, Math.round(len / 8));
  const lace = d < 1400;                          // bracing only where it can be told apart
  const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [cx, cz] of cs) strut(out, x + cx * a, y0 - 0.3, z + cz * a, x + cx * a, y0 + H, z + cz * a, r, col, seg(H), 1, K);
  if (lace) {
    const st = 3.2;
    for (let f = 0; f < 4; f++) {
      const [ax, az] = cs[f], [bx, bz] = cs[(f + 1) % 4];
      for (let y = 0, k = 0; y + st <= H; y += st, k++) {
        const [px, pz, qx, qz] = k & 1 ? [ax, az, bx, bz] : [bx, bz, ax, az];
        strut(out, x + px * a, y0 + y, z + pz * a, x + qx * a, y0 + y + st, z + qz * a, rb, col, 1, 1, K);
      }
    }
  }
  if (out.due()) yield;
  // the jib along the line and the counter-jib behind: a triangular truss, two bottom chords and a
  // top chord, laced on each face; the cab and the counterweight; the A-frame and its ties
  const dir = rng() < 0.5 ? -1 : 1;
  const yj = y0 + H, back = jib * 0.28, th = 1.8;
  const X = (t) => x + dir * t;
  for (const sz of [-0.8, 0.8]) strut(out, X(-back), yj, z + sz, X(jib), yj, z + sz, r, col, seg(jib + back), 1, K);
  strut(out, X(-back), yj + th, z, X(jib), yj + 0.4, z, r, col, seg(jib + back), 1, K);
  if (lace) {
    const st = 3;
    for (let t = -back, k = 0; t + st <= jib; t += st, k++) {
      const h0 = th - (th - 0.4) * Math.max(0, t) / jib, h1 = th - (th - 0.4) * Math.max(0, t + st) / jib;
      for (const sz of [-0.8, 0.8]) strut(out, X(t + (k & 1 ? 0 : st)), yj, z + sz, X(t + (k & 1 ? st : 0)), yj + (k & 1 ? h1 : h0), z, rb, col, 1, 1, K);
      strut(out, X(t), yj, z - 0.8, X(t + st), yj, z + 0.8, rb, col, 1, 1, K);
    }
  }
  const cab = Math.max(1.1, r * 2);
  out(X(1.6), yj - 1.2, z, cab, 1.1, 1.0, col[0] * 0.8, col[1] * 0.8, col[2] * 0.8, 1, 0, 0, 0, 1, K);
  out(X(-back + 2.5), yj - 0.6, z, 2.2, 1.4, 1.2, dark[0], dark[1], dark[2], 1, 0, 0, 0, 1, K);
  for (const sz of [-0.6, 0.6]) strut(out, x, yj, z + sz, x, yj + 6, z, r, col, 1, 1, K);
  strut(out, x, yj + 6, z, X(jib * 0.65), yj + th * 0.5, z, rb, dark, 2, 1, K);
  strut(out, x, yj + 6, z, X(-back), yj + th, z, rb, dark, 1, 1, K);
  if (L.lamps || L.night > 0.1) {
    const rc = Math.max(0.3, 0.0022 * d);
    glowPoint(lamps, x, y0 + H + 6.5, d, RED, rc, 0.2);
    glowPoint(lamps, x + dir * jib, y0 + H, d, RED, rc, 0.2);
  }
  if (out.due()) yield;
}

// ---------------------------------------------------------------------------------------------
// Trackside
// ---------------------------------------------------------------------------------------------
function platformAt(ctx, wx) {
  const P = 1300, i = Math.floor(wx / P);
  const r = worldRng(ctx, 501, i);
  if (r() > 0.5) return null;
  const a = i * P + 200 + r() * 700, len = 150 + 60 * r();
  return wx >= a && wx < a + len ? { a, len, i } : null;
}
// Height of the trackside ground (rail level is 0): the ballast shelf, the bank, then the street.
function tsY(ctx, x, d, plat) {
  const top = plat ? 12.5 : SHELF;
  if (d <= top) return SHELF_Y;
  const g = groundY(ctx, x, d);
  return d < top + 3.4 ? lerp(SHELF_Y, g, smooth(top, top + 3.4, d)) : g;
}

function* trackside(ctx, emit) {
  const out = makeOut(ctx, emit, { zMargin: 1, detailK: 1.2 });
  const Ls = lightState(ctx, out);
  out.limit = ctx.count * 0.72;
  const N = ctx.count;
  const k = 1 / Math.min(1, Math.sqrt(out.density));
  const stretch = (wx, s, salt) => ctx.terrain.stretch(wx, s, salt);

  // overhead line: masts beyond the second track, the second track's wires above it
  // (the masts stand on the bank, so they are tall; the wires that reach the frame are the
  // field-side feeders just beyond them; the contact wires over the tracks are above the window)
  yield* overheadLine(ctx, out, ctx.beatMetres || 56, { d: MAST_D, height: 11, wires: [{ y: 5.4, sag: 0.5, dz: 0.25 }, { y: 4.8, sag: 0.35, dz: 0.25 }] });

  // second track: two rails (continuous, catching a little light) and sleepers
  const rStep = 0.4 * k;
  for (let x = rStep / 2; x < ctx.length; x += rStep) {
    for (const rd of [TRACK2 - 0.72, TRACK2 + 0.72]) out(x, SHELF_Y + 0.42, -rd, rStep * 0.66, 0.05, 0.05, 0.52, 0.5, 0.48, 1, 0, 0, 0, 1, KIND.OTHER);
    if (out.due()) yield;
  }
  for (const { i, x } of cellsAround(ctx, 0.7 * Math.max(1, k * 0.7), 0)) {
    out(x, SHELF_Y + 0.28, -TRACK2, 0.14, 0.05, 0.6, 0.28, 0.26, 0.24, 1, 0, 0, 0, 1, KIND.OTHER);
    if (out.due()) yield;
  }
  // cable trough along the cess
  for (let x = rStep / 2; x < ctx.length; x += rStep) {
    out(x, SHELF_Y + 0.12, -5.7, rStep * 0.66, 0.1, 0.22, 0.5, 0.49, 0.46, 1, 0, 0, 0, 1, KIND.OTHER);
    if (out.due()) yield;
  }

  // signals: a post with a head and one lit aspect, red / green / amber by hash
  for (const { i, wx0 } of cellsAround(ctx, 260, 2)) {
    const r = worldRng(ctx, 511, i);
    if (r() > 0.55) continue;
    const x = wx0 + r() * 260 - ctx.x0, d = 6.4 + r() * 0.5;
    yield* stick(ctx, out, x, SHELF_Y, d, 4.4, 0.09, { color: [0.3, 0.3, 0.3], kind: KIND.OTHER, n: 10 });
    out(x, SHELF_Y + 4.9, -d, 0.32, 0.6, 0.18, 0.08, 0.08, 0.08, 1, 0, 0, 0, 1, KIND.OTHER);
    const u = r(), asp = u < 0.45 ? SIG.green : u < 0.75 ? SIG.red : SIG.amber;
    const ay = SHELF_Y + 4.9 + (asp === SIG.green ? -0.3 : asp === SIG.red ? 0.3 : 0);
    glowPoint(out, x, ay, d - 0.2, asp, 0.09, 0.3, 6);
    // a dwarf signal at the foot of some
    if (r() < 0.4) glowPoint(out, x + 3, SHELF_Y + 0.5, 6.2, r() < 0.5 ? SIG.red : [1.0, 0.95, 0.85], 0.05, 0.25, 5);
  }
  // lineside cabinets and relay boxes
  for (const { i, wx0 } of cellsAround(ctx, 22, 2)) {
    const r = worldRng(ctx, 513, i);
    if (r() > 0.3) continue;
    const x = wx0 + r() * 22 - ctx.x0, d = 6.5 + r() * 0.5, w = 0.5 + 0.7 * r(), h = 0.8 + 0.6 * r();
    const c = r() < 0.6 ? [0.32, 0.38, 0.32] : [0.5, 0.5, 0.48];
    for (let t = 0; t < 3; t++) out(x, SHELF_Y + h * (t + 0.5) / 3, -d, w, h / 5, 0.3, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER);
  }

  // platforms: a raised deck beside the second track, lamps on posts, a shelter
  const P = 1300;
  for (let wxp = Math.floor(ctx.x0 / P) - 1; wxp <= Math.floor((ctx.x0 + ctx.length) / P); wxp++) {
    const pr = worldRng(ctx, 501, wxp);
    if (pr() > 0.5) continue;
    const a = wxp * P + 200 + pr() * 700, len = 150 + 60 * pr();
    if (a > ctx.x0 + ctx.length || a + len < ctx.x0) continue;
    const xa = Math.max(0, a - ctx.x0), xb = Math.min(ctx.length, a + len - ctx.x0);
    const ps = 0.5 * k;
    // the edge (with its white line) and the deck
    for (let x = xa + ps / 2; x < xb; x += ps) {
      out(x, 0.55, -5.0, ps * 0.66, 0.4, 0.06, 0.42, 0.4, 0.37, 1, 0, 0, 0, 1, KIND.OTHER);
      out(x, 0.92, -5.15, ps * 0.66, 0.03, 0.12, 0.76, 0.76, 0.7, 1, 0, 0, 0, 1, KIND.OTHER);
      if (out.due()) yield;
    }
    const nD = Math.round((xb - xa) * 7.3 / (0.9 * k * 0.9 * k));
    const prng = ctx.rng;
    for (let i = 0; i < nD; i++) {
      const x = xa + prng() * (xb - xa), d = 5.25 + prng() * 7.3;
      const c = jitter([0.4, 0.39, 0.37], prng, 0.06);
      out(x, 0.9, -d, 0.75 * k, 0.03, 0.75 * k, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER);
      if (out.due()) yield;
    }
    // lamps every 12 m of world x, with pools on the deck
    for (let wl = Math.ceil(a / 12) * 12; wl < a + len; wl += 12) {
      const x = wl - ctx.x0;
      if (x < -3 || x > ctx.length + 3) continue;
      yield* stick(ctx, out, x, 0.9, 9.5, 4, 0.06, { color: [0.3, 0.32, 0.34], kind: KIND.OTHER, n: 6 });
      if (Ls.lamps) {
        light(out, x, 4.85, 9.2, 0.28, 0.05, 0.08, LED, 1, MOVE.CHASE);
        light(out, x, 4.8, 9.25, 0.45, 0.35, 0.3, LED, 0.08, MOVE.CHASE);
        pool(out, x, 0.9, 8.3, 3.2, LED, 0.14, MOVE.CHASE);
      }
    }
    // a shelter: back wall, roof and a lit advertising panel
    const sx = a + len * (0.3 + 0.3 * pr()) - ctx.x0;
    for (let t = -4; t <= 4; t += 0.5) {
      for (let y = 1.2; y < 3.3; y += 0.5) out(sx + t, y, -11.8, 0.32, 0.32, 0.05, 0.3, 0.33, 0.36, 0.6, 0, 0, 0, 1, KIND.OTHER);
      out(sx + t, 3.5, -10.8, 0.32, 0.06, 1.2, 0.25, 0.26, 0.27, 1, 0, 0, 0, 1, KIND.OTHER);
    }
    // (the panel was one splat 1.2 m wide: at 11 m, under the blur, a white ball of light a third
    // of the frame high. Now a small sheet of panes, a poster's two colours, dimmer.)
    if (Ls.signs) {
      const pc = NEON[(hashInts(L0(ctx).ws, 503, wxp) >>> 0) % NEON.length];
      for (let u = 0; u < 3; u++) for (let v = 0; v < 5; v++) light(out, sx + 2.1 + u * 0.4, 1.3 + v * 0.36, 11.6, 0.2, 0.18, 0.04, v >= 3 ? pc : [0.9, 0.95, 1.0], 0.6);
    }
    // the platform's back wall / fence at the deck edge
    for (let x = xa + ps / 2; x < xb; x += ps) {
      for (const y of [1.4, 2.0]) out(x, y, -12.6, ps * 0.66, 0.3, 0.05, 0.3, 0.3, 0.3, 1, 0, 0, 0, 1, KIND.FENCE);
      if (out.due()) yield;
    }
  }

  // the boundary at the top of the bank, by stretch: a low brick parapet (graffiti in places), a
  // steel palisade, or an open post-and-rail fence that leaves the view down into the street
  {
    const fd = SHELF + 0.15;
    const style = (wx) => { const v = stretch(wx, 420, 61); return v > 0.58 ? 'brick' : v > 0.36 ? 'palisade' : 'rail'; };
    const step = 0.16 * k;
    const GC = [[0.6, 0.22, 0.4], [0.2, 0.42, 0.6], [0.66, 0.52, 0.18], [0.28, 0.5, 0.3], [0.7, 0.7, 0.66], [0.48, 0.25, 0.55], [0.12, 0.12, 0.13]];
    for (let x = step / 2; x < ctx.length; x += step) {
      const wx = ctx.x0 + x;
      if (platformAt(ctx, wx)) continue;
      const st = style(wx);
      if (st === 'brick') {
        if (Math.floor(wx / step) % 3) continue;
        const panel = Math.floor(wx / 5);
        let c = jitter(BRICK[1], ctx.rng, 0.08);
        if (worldHash(ctx, 521, panel) < 0.3 && stretch(wx, 160, 63) > 0.4) c = GC[Math.floor(worldHash(ctx, 523, panel, Math.floor(wx / 1.3)) * GC.length)];
        out(x, SHELF_Y + 0.45, -fd, step * 2, 0.42, 0.15, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.FENCE);
        out(x, SHELF_Y + 0.92, -fd, step * 2, 0.06, 0.22, 0.48, 0.47, 0.44, 1, 0, 0, 0, 1, KIND.FENCE);
      } else if (st === 'palisade') {
        // pales every 0.25 m: thin uprights that read as a grey veil under blur
        if (Math.floor(wx / 0.25) === Math.floor((wx - step) / 0.25)) continue;
        out(x, SHELF_Y + 0.8, -fd, 0.035, 0.75, 0.03, 0.3, 0.34, 0.32, 1, 0, 0, 0, 1, KIND.FENCE);
      } else {
        // posts every 2.5 m
        if (Math.floor(wx / 2.5) === Math.floor((wx - step) / 2.5)) continue;
        out(x, SHELF_Y + 0.55, -fd, 0.05, 0.55, 0.05, 0.36, 0.35, 0.33, 1, 0, 0, 0, 1, KIND.FENCE);
      }
      if (out.due()) yield;
    }
    // the horizontal rails of palisade and post-and-rail
    for (let x = rStep / 2; x < ctx.length; x += rStep) {
      const wx = ctx.x0 + x;
      if (platformAt(ctx, wx) || style(wx) === 'brick') continue;
      for (const y of style(wx) === 'palisade' ? [0.35, 1.35] : [0.5, 1.05]) out(x, SHELF_Y + y, -(fd + 0.05), rStep * 0.66, 0.035, 0.03, 0.32, 0.33, 0.31, 1, 0, 0, 0, 1, KIND.FENCE);
      if (out.due()) yield;
    }
  }

  // backs of low industrial units below the bank, with the odd security light and lit window
  // (none along the widest of a river reach, nor the bank's trees: the view there is the water)
  const Lr = L0(ctx), openView = (wx) => riverNear(Lr, wx) < 200;
  for (const { i, wx0 } of cellsAround(ctx, 46, 30)) {
    const r = worldRng(ctx, 531, i);
    if (r() < 0.45 || openView(wx0 + 23)) continue;
    const w = 24 + 18 * r(), dep = 10 + 6 * r(), h = 3.8 + 3 * r();
    const x = wx0 + 23 - ctx.x0, d = 15.5 + dep / 2 + r() * 4;
    const id = hashInts(L0(ctx).ws, 531, i);
    yield* cityBlock(ctx, out, x, d, { w, dep, h, id, wall: CONCRETE[Math.floor(r() * CONCRETE.length)], lit: Ls.lit * 0.25, floorH: h * 0.5, bayW: 6, k: 1.3, dark: false, sideWindows: false });
    if (Ls.lamps && r() < 0.7) {
      const lx = x + (r() - 0.5) * w * 0.7, ly = groundY(ctx, x, d) + h * 0.75;
      glowPoint(out, lx, ly, d - dep / 2 - 0.3, r() < 0.5 ? [1.0, 0.86, 0.64] : SODIUM, 0.12, 0.25, 6);
      light(out, lx, ly - 1.6, d - dep / 2 - 0.2, 2.6, 2.2, 0.1, [1.0, 0.82, 0.58], 0.1);
      pool(out, lx, groundY(ctx, lx, d - dep / 2 - 3), d - dep / 2 - 3, 4.5, [1.0, 0.82, 0.58], 0.12);
    }
  }
  // buddleia and sycamore on the bank, dark masses
  for (const { i, wx0 } of cellsAround(ctx, 18, 6)) {
    const r = worldRng(ctx, 541, i);
    if (r() > 0.22 * smooth(0.45, 0.8, stretch(wx0, 300, 65))) continue;
    const x = wx0 + r() * 18 - ctx.x0, d = SHELF + 3 + r() * 6;
    if (platformAt(ctx, wx0) || openView(wx0)) continue;
    yield* broadleaf(ctx, withMove(out, grove(i & 1 ? 3 : 1)), x, d, { height: 4 + 4 * r(), y: tsY(ctx, x, d, null) - 0.2, rng: r, color: [0.14, 0.2, 0.11], n: Math.round(80 * out.density) + 12 });
  }

  // ground: ballast shelf (both tracks), the bank, then the yard / street at the foot
  out.limit = Infinity;
  const rest = out.left();
  const shelfN = Math.round(rest * 0.22), bankN = Math.round(rest * 0.16);
  {
    const rng = ctx.rng;
    const area = ctx.length * (SHELF - 2.5);
    const rr = Math.sqrt((3.5 * area) / (Math.PI * shelfN));
    for (let i = 0; i < shelfN; i++) {
      const x = rng() * ctx.length, d = 2.5 + rng() * (SHELF - 2.5);
      const c = jitter(d > 5.0 && d < 6.4 ? [0.36, 0.33, 0.29] : PAL.ballast, rng, 0.22);
      out(x, SHELF_Y + (d < 5 ? 0.12 : 0), -d, rr, rr * 0.15, rr, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.GROUND);
      if (out.due()) yield;
    }
  }
  {
    // the bank face from the shelf edge down to street level (behind a platform it starts later)
    const rng = ctx.rng;
    const area = ctx.length * 4.5;
    const rr = Math.sqrt((3.5 * area) / (Math.PI * bankN));
    for (let i = 0; i < bankN; i++) {
      const x = rng() * ctx.length;
      const plat = platformAt(ctx, ctx.x0 + x);
      const top = plat ? 12.5 : SHELF;
      const d = top + rng() * 4.5;
      const y = tsY(ctx, x, d, plat);
      const c = jitter(mix3([0.16, 0.22, 0.12], [0.34, 0.31, 0.27], noise2((ctx.x0 + x) / 6, d, 11)), rng, 0.2);
      out(x, y, -d, rr, rr * 0.5, rr, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.GROUND);
      if (out.due()) yield;
    }
  }
  const L = L0(ctx);
  yield* fillGround(ctx, out, {
    dNear: SHELF + 4, dFar: ctx.zFar + 1, power: 1.2, cover: 4, slope: false,
    color: (wx, d, rng) => (d < 31 ? jitter([0.28, 0.27, 0.25], rng, 0.15) : groundColor(L, wx, d, rng)),
  });
}
function L0(ctx) { return layout(ctx); }

// ---------------------------------------------------------------------------------------------
// Streets and blocks, shared by near and mid
// ---------------------------------------------------------------------------------------------

// Lamps along parallel street k (alternating sides) and the cross streets running away (avenues
// lit all the way, side streets in the near band only). Pools only where they can be seen.
function* streetLights(ctx, out, L, dLo, dHi, far) {
  const Ls = out.L;
  for (let k = 0; k < L.rows.length; k++) {
    const q = L.rows[k];
    if (q.D < dLo - 10) continue;
    if (q.D >= dHi) break;
    if (far && !q.art) continue;
    const sp = far ? (out.density < 0.4 ? 88 : 44) : k === 0 ? 22 : 30;    // the street right below the line gets more
    const c = q.led ? LED : SODIUM;
    for (const { i, wx0 } of cellsAround(ctx, sp, 2)) {
      const side = i & 1 ? 1 : -1;
      const d = q.D + side * (q.w / 2 + 0.8);
      if (d < dLo || d >= dHi) continue;
      if (inRiver(L, wx0, d)) continue;
      yield* streetLamp(ctx, out, wx0 - ctx.x0, d, { color: c, dd: -side * 1.2, pool: !far, h: far ? 10 : 8 });
      // (banners on the lamp posts were tried and taken out again: at 30 to 60 m on a real GPU they read as soft coloured blobs, not cloth)
    }
  }
  // cross streets: lamps every 30 m going away from the line
  const ja = Math.floor((ctx.x0 - 20) / CW), jb = Math.floor((ctx.x0 + ctx.length + 20) / CW) + 1;
  for (let j = ja; j <= jb; j++) {
    const avenue = j % 3 === 0;
    if (far && !avenue) continue;
    const cx = crossX(L, j);
    const x = cx - ctx.x0;
    if (x < -15 || x > ctx.length + 15) continue;
    const sp = far ? (out.density < 0.4 ? 100 : 50) : 32;
    const c = avenue ? SODIUM : (hashInts(L.ws, 35, j) & 1 ? LED : SODIUM);
    for (let t = Math.ceil(dLo / sp); t * sp < dHi; t++) {
      const d = t * sp;
      const k = rowAt(L, d);
      const wet = inRiver(L, cx, d);                      // an avenue crosses on its bridge, lamps and all
      if (k < 0 || !crossIn(L, k, j) || (wet && !avenue)) continue;
      const side = t & 1 ? 1 : -1;
      yield* streetLamp(ctx, wet ? withMirror(out, wetBlock(ctx, L, cx).lv) : out, x + side * (crossW(j) / 2 + 0.6), d, wet ? { color: c, dx: -side * 1.2, pool: false, h: 7.5, y: groundY(ctx, x, d) + 0.5 } : { color: c, dx: -side * 1.2, pool: !far, h: far ? 10 : 7.5 });
    }
  }
}

// Whether world x range [a, b] crosses either end of this chunk.
function acrossEnds(ctx, a, b) { const e = ctx.x0 + ctx.length; return (a < ctx.x0 && b > ctx.x0) || (a < e && b > e); }

// One block (row k, between cross streets j and j+1) in the near band: terraces, flats, shops,
// a floodlit yard or a small park, by world hash. Heights grow with distance.
function* nearBlock(ctx, out, L, k, j, opts) {
  const q = L.rows[k], qn = L.rows[k + 1];
  if (!qn) return;
  const xa = crossX(L, j) + (crossIn(L, k, j) ? crossW(j) / 2 + 3 : 0);
  const xb = crossX(L, j + 1) - (crossIn(L, k, j + 1) ? crossW(j + 1) / 2 + 3 : 0);
  const da = q.D + q.w / 2 + 3;
  let db = qn.D - qn.w / 2 - 3;
  if (xb < ctx.x0 - 60 || xa > ctx.x0 + ctx.length + 60) return;
  const r = worldRng(ctx, 601, k, j);
  const bid = hashInts(L.ws, 601, k, j);
  const u = r();
  const Ls = out.L;
  const xm = (xa + xb) / 2, rn = riverNear(L, xm);
  if (rn < da + 12) return;                      // under the water
  const dist = district(L, xm);
  let type = blockType(dist, u, da);
  // by the river: the block stops at the bank, and the one on the bank is an open quay (anything
  // that stood there would hide the water from an eye 8.6 m above the street)
  if (rn < RIVER_FAR) { if (rn - 5 < db) db = rn - 5; if (db - da < 24 || rn - db < 60) type = 'quay'; }
  if (type === 'pitch' && (xb - xa < 44 || db - da < 30)) type = 'park';
  if (type === 'sheds' && db - da < 22) type = 'yard';
  // how fast the buildings rise with distance: quickly downtown, hardly at all in the low districts
  const grow = dist === 'downtown' ? Math.max(smooth(40, 300, da), smooth(20, 150, da)) : smooth(40, 300, da) * (dist === 'lowrise' || dist === 'park' ? 0.3 : dist === 'works' ? 0.2 : 1);
  if (type === 'quay') {
    // lamps along the water's edge (low, warm, close together: a promenade), and on some a lit kiosk
    // (the ground between is whatever groundColor says: paving and grass)
    const y0 = groundY(ctx, xm - ctx.x0, db);
    for (let lx = Math.ceil(xa / 16) * 16; lx < xb; lx += 16) yield* streetLamp(ctx, out, lx - ctx.x0, db + 1, { h: 4.2, color: [1.0, 0.85, 0.6], R: 4.5 });
    if (r() < 0.4 && db - da > 14) {
      const kx = lerp(xa + 8, xb - 8, r()) - ctx.x0, kd = db - 7, nc = NEON[Math.floor(r() * NEON.length)];
      yield* cityBlock(ctx, out, kx, kd, { w: 9, dep: 5, h: 3.3, id: bid, wall: RENDER[0], lit: Ls.signs ? 1 : 0, floorH: 3, bayW: 2.2, k: opts.k, sideWindows: false, y: y0 - 0.2 });
      if (Ls.signs) { for (let t = 0; t < 8; t++) light(out, kx - 3.5 + t, y0 + 3.7, kd - 2.6, 0.62, 0.16, 0.05, nc, 0.95, chorus(bid & 7)); pool(out, kx, y0, kd - 5, 5, [1.0, 0.86, 0.64], 0.14); }
    }
  } else if (type === 'sheds') {
    // works: one or two wide low sheds, few lit windows, security lamps washing the wall; on some
    // a brick chimney with its red lamp and a plume
    const n = xb - xa > 60 ? 2 : 1, W = (xb - xa - 6) / n;
    for (let t = 0; t < n; t++) {
      const w = W * (0.7 + 0.25 * r()), dep = Math.min(db - da - 8, 18 + 10 * r()), h = 7 + 4 * r();
      const cx = xa + 3 + (t + 0.5) * W - ctx.x0, cd = da + 4 + dep / 2 + r() * Math.max(0, db - da - dep - 8);
      const mat = r() < 0.5 ? CONCRETE : RENDER;
      yield* cityBlock(ctx, out, cx, cd, { w, dep, h, id: hashInts(bid, 21, t), wall: mat[Math.floor(r() * mat.length)], lit: Ls.lit * 0.2, floorH: h * 0.5, bayW: 7, k: opts.k * 1.2, dark: false, sideWindows: false });
      if (Ls.lamps) {
        const y0 = groundY(ctx, cx, cd), df = cd - dep / 2, lc = r() < 0.5 ? [0.92, 0.96, 1.0] : SODIUM;
        for (const s of [-0.3, 0.3]) {
          glowPoint(out, cx + s * w, y0 + h * 0.8, df - 0.3, lc, Math.max(0.14, 0.0016 * df), 0.22, 6);
          light(out, cx + s * w, y0 + h * 0.45, df - 0.2, w * 0.2, h * 0.4, 0.1, lc, 0.1);
          pool(out, cx + s * w, y0, df - 4, 6, lc, 0.13);
        }
      }
    }
    if (r() < 0.4) {
      const cx = lerp(xa + 6, xb - 6, r()) - ctx.x0, cd = db - 5, H = 30 + 14 * r(), y0 = groundY(ctx, cx, cd);
      yield* cityBlock(ctx, out, cx, cd, { w: 3.2, dep: 3.2, h: H, id: bid + 5, wall: BRICK[0], lit: 0, floorH: 3.1, bayW: 3, k: opts.k, dark: false, sideWindows: false });
      if (Ls.night > 0.1) glowPoint(out, cx, y0 + H + 1, cd - 1.6, RED, Math.max(0.3, 0.0024 * cd), 0.22);
      const R0 = Math.max(1.6, 0.01 * cd), lean = (r() < 0.5 ? -1 : 1) * (0.5 + 0.4 * r());
      for (let t = 0; t < 6; t++) {
        const R = R0 * (1 + 0.4 * t), c = 0.72 + 0.06 * r();
        out(cx + lean * R0 * t * 0.9, y0 + H + R0 * 0.8 + t * R0 * 1.1, -cd, R * 0.9, R * 0.75, R * 0.8, c, c * 0.97, c * 0.95, 0.5 * (1 - t / 7), 0, 0, 0, 1, KIND.OTHER, MOVE.VAPOUR);
      }
    }
  } else if (type === 'pitch') {
    // a floodlit pitch: the grass lit green-white from four masts, touchlines, a goal at each end
    const w = Math.min(xb - xa - 8, 76), dep = Math.min(db - da - 8, 46);
    const cx = xm - ctx.x0, cd = (da + db) / 2, y0 = groundY(ctx, cx, cd), G = [0.6, 1.0, 0.64];
    for (const sx of [-1, 1]) for (const sd of [-1, 1]) {
      const mx = cx + sx * (w / 2 + 2), md = cd + sd * (dep / 2 + 2);
      yield* stick(ctx, out, mx, y0, md, 16, 0.16, { color: [0.36, 0.36, 0.38], kind: KIND.OTHER, n: 10 });
      if (Ls.lamps) {
        for (const ox of [-0.6, 0, 0.6]) light(out, mx + ox, y0 + 16.2, md - 0.3, 0.24, 0.2, 0.1, [0.95, 0.98, 1.0], 1);
        light(out, mx, y0 + 16.2, md - 0.4, 2.4, 1.5, 0.6, [0.95, 0.98, 1.0], 0.2);
      }
    }
    if (Ls.lamps) {
      const nx = Math.max(3, Math.round(w / 11)), nd = Math.max(2, Math.round(dep / 11));
      for (let a = 0; a < nx; a++) for (let b = 0; b < nd; b++) pool(out, cx - w / 2 + (a + 0.5) * w / nx, y0, cd - dep / 2 + (b + 0.5) * dep / nd, w / nx * 0.8, G, 0.2);
      // touchlines (near and far), halfway line and goals, sized from distance so they stay a line
      const lw = Math.max(0.3, 0.0035 * cd), nl = Math.max(4, Math.round(w / 6));
      for (const sd of [-1, 1]) for (let a = 0; a < nl; a++) light(out, cx - w / 2 + (a + 0.5) * w / nl, y0 + 0.1, cd + sd * dep / 2, w / nl * 0.62, 0.03, lw, [0.9, 1.0, 0.9], 0.5);
      for (const sx of [-1, 0, 1]) light(out, cx + sx * w / 2, y0 + 0.1, cd, lw, 0.03, dep * 0.45, [0.9, 1.0, 0.9], 0.4);
      for (const sx of [-1, 1]) {
        const gx = cx + sx * w / 2, gr = Math.max(0.09, 0.0012 * cd), W1 = [1.0, 1.0, 0.96];
        light(out, gx, y0 + 2.5, cd, gr, gr, 3.6, W1, 0.9);
        for (const sd of [-1, 1]) light(out, gx, y0 + 1.25, cd + sd * 3.6, gr, 1.25, gr, W1, 0.9);
      }
    }
    if (out.due()) yield;
  } else if (type === 'terrace') {
    // a row of narrow two- and three-storey houses under one roof, front gardens, chimneys
    const hw = 5 + 1.2 * r(), storeys = r() < 0.7 ? 2 : 3;
    const h = storeys * 2.9 + 0.4, dep = 8 + 2 * r();
    const wall = BRICK[Math.floor(r() * BRICK.length)];
    const n = Math.max(1, Math.floor((xb - xa) / hw));
    const W = n * hw;
    yield* cityBlock(ctx, out, xa + W / 2 - ctx.x0, da + 2 + dep / 2, { w: W, dep, h, id: bid, wall, roofH: 2.6, party: hw, bayW: hw / 2, floorH: 2.9, k: opts.k });
    // the back row facing the next street
    if (db - da > 30 && db < ctx.zFar) yield* cityBlock(ctx, out, xa + W / 2 - ctx.x0, db - dep / 2, { w: W, dep, h, id: bid + 1, wall: BRICK[Math.floor(r() * BRICK.length)], roofH: 2.6, party: hw, bayW: hw / 2, floorH: 2.9, k: opts.k * 1.2 });
  } else if (type === 'flats' || type === 'shops') {
    // plots of 14..34 m along the street, flats or shops-with-flats, rising with distance
    let x = xa;
    let p = 0;
    while (x < xb - 8) {
      const pr = makeRng(hashInts(bid, 3, p));
      const w = Math.min(xb - x, 14 + 20 * pr());
      const storeys = Math.round(2 + 1.6 * pr() + grow * (3 + 5 * pr()));
      const h = storeys * 3.1 + (type === 'shops' ? 1.2 : 0);
      const dep = 10 + 8 * pr();
      const mat = pr() < 0.5 ? BRICK : pr() < 0.6 ? RENDER : CONCRETE;
      const shop = type === 'shops' || pr() < 0.22 ? { color: NEON[Math.floor(pr() * NEON.length)] } : null;
      if (out.n > opts.cap && !acrossEnds(ctx, x, x + w)) { x += w; p++; continue; }
      yield* cityBlock(ctx, out, x + w / 2 - ctx.x0, da + 1 + dep / 2, { w: w - 0.6, dep, h, id: hashInts(bid, 5, p), wall: mat[Math.floor(pr() * mat.length)], shop, k: opts.k, pattern: opts.pattern });
      // a lit billboard on the roof of one plot in ten of the first two rows, facing the line
      const bb = hashInts(bid, 9, p);
      if (k <= 1 && w > 13 && h < 24 && (bb & 1023) < (dist === 'highstreet' ? 330 : 100)) yield* billboard(ctx, out, x + w / 2 - ctx.x0, da + 2.6, groundY(ctx, x + w / 2 - ctx.x0, da + 1) + h, Math.min(w - 2, 14), bb);
      if (db - da > 34 && db < ctx.zFar && pr() < 0.7) {     // the back row beyond the band belongs to nobody
        const h2 = Math.round(storeys * (0.8 + 0.6 * pr())) * 3.1;
        yield* cityBlock(ctx, out, x + w / 2 - ctx.x0, db - dep / 2, { w: w - 0.6, dep, h: h2, id: hashInts(bid, 7, p), wall: mat[Math.floor(pr() * mat.length)], k: opts.k * 1.3, pattern: opts.pattern });
      }
      x += w; p++;
    }
  } else if (type === 'yard') {
    // a builders' or bus yard: a shed, floodlights on tall poles, light on the ground
    const w = Math.min(36, xb - xa - 4), dep = 16;
    if (w > 10) yield* cityBlock(ctx, out, xb - w / 2 - 2 - ctx.x0, db - dep / 2, { w, dep, h: 7 + 3 * r(), id: bid, wall: CONCRETE[Math.floor(r() * CONCRETE.length)], lit: 0.1, floorH: 4, bayW: 6, k: opts.k * 1.2, sideWindows: false });
    const nl = 2 + Math.floor(r() * 3);
    for (let t = 0; t < nl; t++) {
      const lx = lerp(xa + 6, xb - 6, (t + 0.5) / nl) - ctx.x0, ld = lerp(da + 4, db - 4, r() * 0.5);
      const y0 = groundY(ctx, lx, ld);
      yield* stick(ctx, out, lx, y0, ld, 14, 0.15, { color: [0.35, 0.35, 0.36], kind: KIND.OTHER, n: 10 });
      if (Ls.lamps) {
        for (const ox of [-0.5, 0.5]) light(out, lx + ox, y0 + 14.2, ld - 0.3, 0.25, 0.18, 0.1, [0.95, 0.97, 1.0], 1);
        light(out, lx, y0 + 14.2, ld - 0.4, 2.2, 1.4, 0.6, [0.95, 0.97, 1.0], 0.18);
        pool(out, lx, y0, ld - 6, 14, [0.95, 0.97, 1.0], 0.12);
        pool(out, lx, y0, ld - 5, 6, [0.95, 0.97, 1.0], 0.14);
      }
    }
    // parked vans and lorries
    for (let t = 0; t < 5; t++) if (r() < 0.6) yield* car(ctx, out, lerp(xa + 5, xb - 5, r()) - ctx.x0, lerp(da + 3, db - 20, r()), r() < 0.5 ? [0.62, 0.62, 0.6] : [0.3, 0.32, 0.36], 1, 0);
  } else {
    // a small park: dark trees, a few path lamps. In a park district the trees stand apart on lawns
    // (the city shows between and over them) and a lit path crosses each block corner to corner.
    const big = dist === 'park';
    const nT = Math.round((xb - xa) * (db - da) / (big ? 620 : 260));
    if (big) {
      const dir = (bid >>> 3) & 1, nL = Math.max(4, Math.round(Math.hypot(xb - xa, db - da) / 15));
      for (let t = 0; t < nL; t++) {
        const a = (t + 0.5) / nL;
        yield* streetLamp(ctx, out, lerp(xa, xb, a) - ctx.x0, lerp(da, db, dir ? a : 1 - a), { h: 4.2, color: [1.0, 0.85, 0.6], R: 5 });
      }
    }
    for (let t = 0; t < nT; t++) {
      const tx = lerp(xa, xb, r()) - ctx.x0, td = lerp(da, db, r());
      // groups 1 and 3, by a 9 m world cell along and across, so neighbours mostly differ
      const g = 1 + 2 * ((Math.floor((tx + ctx.x0) / 9) + Math.floor(td / 9)) & 1);
      yield* cityTree(ctx, withMove(out, grove(g)), tx, td, (big ? 7 : 10) + 8 * r(), r, big ? 0.7 : 0.45);
    }
    for (let t = 0; t < 4; t++) yield* streetLamp(ctx, out, lerp(xa, xb, r()) - ctx.x0, lerp(da, db, r()), { h: 4, color: r() < 0.5 ? LED : [1.0, 0.85, 0.6], R: 4, chase: false });
  }
}

// Parked cars along the kerbs of street k, and some traffic with lights on the busier streets.
function* streetCars(ctx, out, L, dLo, dHi) {
  for (let k = 0; k < L.rows.length; k++) {
    const q = L.rows[k];
    if (q.D < dLo) continue;
    if (q.D >= dHi) break;
    for (const { i, wx0 } of cellsAround(ctx, 6.2, 3)) {
      const h = hashInts(L.ws, 611, k, i);
      const u = (h & 1023) / 1024;
      if (inRiver(L, wx0, q.D)) continue;
      const j = Math.round(wx0 / CW);
      if (Math.abs(wx0 - crossX(L, j)) < crossW(j) / 2 + 4) continue;
      const col = CAR[(h >>> 10) % CAR.length];
      if (u < 0.5) yield* car(ctx, out, wx0 - ctx.x0, q.D + q.w / 2 - 1.1, col, 1, 0);             // parked, far kerb
      else if (u < 0.85) yield* car(ctx, out, wx0 - ctx.x0, q.D - q.w / 2 + 1.1, col, -1, 0);       // parked, near kerb
      else if (k > 0 && u < (q.art ? 0.97 : 0.9) && out.L.lamps) yield* car(ctx, out, wx0 - ctx.x0, q.D + ((h >>> 20) & 1 ? 1.6 : -1.6), col, (h >>> 20) & 1 ? 1 : -1, 1);
    }
  }
}

// Traffic on the first street, the one right under the viaduct (it runs the whole line, river or
// no river): a lamp line over each of its two lanes (kit MOVE.TRAFFIC: the shader lights only the
// lamps of the vehicles and runs them along it) and body lines beside it. The far lane runs the
// train's way (red: tail lamps, falling slowly back through the window), the near lane against it
// (headlamps). The streets had only cars standing with their lamps on. With motion off the lamp
// lines are all but invisible (their baked opacity), so the street is simply empty.
const STREET_BODY = [[BODY.LOWER, 0.6, 0.32], [BODY.CABIN, 1.2, 0.26], [BODY.BOX, 1.9, 0.6]];
function* streetTraffic(ctx, out, L) {
  if (!out.L.lamps) return;
  const q = L.rows[0];
  if (q.D < ctx.zNear + 2 || q.D > ctx.zFar - 2) return;
  const st = 1.2 / Math.min(1, Math.sqrt(out.density));
  const first = Math.ceil(ctx.x0 / st), last = Math.floor((ctx.x0 + ctx.length) / st);
  for (let g = first; g <= last; g++) {
    const wx = g * st, x = wx - ctx.x0;
    if (wx < ctx.x0 || wx >= ctx.x0 + ctx.length || inRiver(L, wx, q.D)) continue;
    for (const c of [-1, 1]) {
      const d = q.D + c * 1.35, y = groundY(ctx, x, d) + 0.1, col = c < 0 ? [1.0, 0.95, 0.82] : [1.0, 0.09, 0.05];
      out(x, y + (c < 0 ? 0.68 : 0.8), -d, st * 0.72, 0.07, 0.07, col[0], col[1], col[2], 0.05, 0, 0, 0, 1, KIND.LIGHT, MOVE.TRAFFIC_1);
      for (const B of STREET_BODY) trafficBody(out, x, y + B[1], -(d + 0.1), st, B[2], B[0], c > 0, 1);
    }
    if (out.due()) yield;
  }
}

// Street trees along a few streets.
function* streetTrees(ctx, out, L, dLo, dHi) {
  for (let k = 0; k < L.rows.length; k++) {
    const q = L.rows[k];
    if (q.D < dLo) continue;
    if (q.D >= dHi) break;
    if (!q.trees) continue;
    for (const { i, wx0 } of cellsAround(ctx, 13, 8)) {
      const r = worldRng(ctx, 621, k, i);
      if (r() < 0.25 || inRiver(L, wx0, q.D) || (k < 2 && riverNear(L, wx0) < 200)) continue;   // none on the quay: they would hide the water
      const j = Math.round(wx0 / CW);
      if (Math.abs(wx0 - crossX(L, j)) < crossW(j) / 2 + 3) continue;
      // neighbours alternate between groups 0 and 2 (every splat of a tree, trunk and crown, in one)
      yield* cityTree(ctx, withMove(out, grove(i & 1 ? 2 : 0)), wx0 - ctx.x0, q.D + q.w / 2 + 1.5, 6 + 5 * r(), r, 1);
    }
  }
}

// Banners on the lamp posts of the two streets nearest the line, in stretches (a district's own
// colours, two to a stretch): a pair of tall cloth banners hung from brackets either side of the
// post, lit by the lamp above. By night they are dim coloured lights (they take the beat and the
// hue turn with the other lights); by day cloth. They flutter (MOVE.FLAG) on their own clock, the
// mid band blowing harder. Drawn a third as large again as life (2.4 m) so they read at 35 to 50 m.
const BANNER = [[1.0, 0.18, 0.36], [0.2, 0.55, 1.0], [1.0, 0.72, 0.12], [0.3, 1.0, 0.62], [0.78, 0.32, 1.0], [1.0, 0.42, 0.18]];
function banners(ctx, out, L, x, d, i) {
  const wx = ctx.x0 + x, st = Math.floor(wx / 1100);
  const h = hashInts(L.ws, 641, st);
  if ((h & 1023) > 560) return;                       // half the line or so
  const night = out.L.lamps, y0 = groundY(ctx, x, d);
  const c1 = BANNER[(h >>> 10) % BANNER.length], c2 = BANNER[((h >>> 10) + 1 + ((h >>> 14) % (BANNER.length - 1))) % BANNER.length];
  for (const s of [-1, 1]) {
    const c = (s > 0) === ((i & 1) === 0) ? c1 : c2, bx = x + s * 0.75;
    for (const by of [6.55, 4.05]) strut(out, x, y0 + by, -d, bx + s * 0.5, y0 + by, -d, 0.035, [0.25, 0.26, 0.27], 1, 1, KIND.OTHER);   // the brackets, top and bottom
    for (let cx = 0; cx < 3; cx++) {
      for (let cy = 0; cy < 6; cy++) {
        const px = bx + (cx - 1) * 0.3, py = y0 + 6.4 - (cy + 0.5) * 0.4;
        const tone = cy === 5 || cy === 0 ? 0.8 : 1;        // a darker hem top and bottom
        // the cloth (opaque, so the facade's windows do not show through it), and by night its glow
        out(px, py, -(d + 0.02), 0.2, 0.27, 0.04, c[0] * 0.72 * tone, c[1] * 0.72 * tone, c[2] * 0.72 * tone, 1, 0, 0, 0, 1, KIND.OTHER, MOVE.FLAG);
        if (night) out(px, py, -(d - 0.02), 0.2, 0.27, 0.04, c[0], c[1], c[2], 0.55 * tone, 0, 0, 0, 1, KIND.LIGHT, MOVE.FLAG);
      }
    }
  }
}

// Traffic signals at the junctions near the line: a pole on two corners, each with a head facing
// along the street and one along the cross street, showing what a junction shows: green one way and
// red the other (or amber). Drawn half as large again as life.
function* trafficSignals(ctx, out, L) {
  const ja = Math.floor((ctx.x0 - 20) / CW), jb = Math.floor((ctx.x0 + ctx.length + 20) / CW) + 1;
  const pole = [0.22, 0.23, 0.24], box = [0.1, 0.1, 0.11];
  for (let j = ja; j <= jb; j++) {
    const cx = crossX(L, j), cw = crossW(j);
    for (let k = 0; k < L.rows.length && L.rows[k].D < 230; k++) {
      const q = L.rows[k];
      if (q.D < ctx.zNear - 5 || !crossIn(L, k, j) || inRiver(L, cx, q.D)) continue;
      const h = hashInts(L.ws, 651, k, j);
      if (j % 3 !== 0 && (h & 255) > 150) continue;     // avenues always, side streets in three of five
      const phase = (h >>> 8) % 3;                         // 0: the street green, 1: amber, 2: red
      for (const s of [-1, 1]) {
        const x = cx - ctx.x0 + s * (cw / 2 + 1.2), d = q.D - s * (q.w / 2 + 1.2);
        if (x < -2 || x > ctx.length + 2) continue;
        const y0 = groundY(ctx, x, d), H = 5;
        strut(out, x, y0, -d, x, y0 + H, -d, 0.09, pole, 4, 1, KIND.OTHER);
        // the head facing along the street (seen side on, so it shows towards the window by its
        // glow) and the head on the cross street, facing the line
        for (const [hx, hd, street] of [[x - s * 0.5, d - 0.2, true], [x, d - 0.45, false]]) {
          for (let t = 0; t < 3; t++) out(hx, y0 + H - 0.6 + t * 0.5, -hd, 0.26, 0.28, 0.2, box[0], box[1], box[2], 1, 0, 0, 0, 1, KIND.OTHER);
          if (!out.L.signs) continue;
          const asp = street ? phase : (phase === 2 ? 0 : 2);       // the cross street shows the other
          const c = asp === 0 ? SIG.green : asp === 1 ? SIG.amber : SIG.red;
          glowPoint(out, hx, y0 + H - 0.6 + (2 - asp) * 0.5, hd - 0.25, c, 0.17, 0.3, 5);
        }
      }
      if (out.due()) yield;
    }
  }
}

// A billboard on a roof, facing the line: a steel frame on legs and a lit panel, its picture three
// blocks of colour (a ground, a shape and a strip of lettering) from its id. Floodlights on arms
// above it. By day the picture is paint. w: panel width; base: the roof's height.
const BILL = [[1.0, 0.2, 0.3], [0.2, 0.6, 1.0], [1.0, 0.8, 0.15], [0.35, 1.0, 0.5], [0.7, 0.3, 1.0], [1.0, 0.45, 0.15], [0.15, 0.92, 1.0], [1.0, 0.97, 0.92]];
function* billboard(ctx, out, x, d, base, w, id) {
  const r = makeRng(hashInts(id, 13));
  const H = 5, y0 = base + 1.4, steel = [0.24, 0.25, 0.26];
  const lit = out.L.signs;
  // legs and the back of the panel (rigid: STILL)
  const so = withMove(out, MOVE.STILL);
  for (const t of [-0.38, 0, 0.38]) {
    strut(so, x + t * w, base - 0.2, -(d + 0.9), x + t * w, y0 + H * 0.6, -(d + 0.15), 0.08, steel, 2, 1, KIND.OTHER);
    strut(so, x + t * w, base - 0.2, -(d + 0.1), x + t * w, y0, -(d + 0.1), 0.08, steel, 1, 1, KIND.OTHER);
  }
  const cs = Math.max(0.36, detail(out, d, 0.9)), nx = Math.max(4, Math.round(w / cs)), ny = Math.max(2, Math.round(H / cs));
  const su = w / nx * 0.68, sv = H / ny * 0.68;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) so(x - w / 2 + (i + 0.5) * w / nx, y0 + (j + 0.5) * H / ny, -(d + 0.12), su, sv, 0.06, steel[0] * 0.6, steel[1] * 0.6, steel[2] * 0.6, 1, 0, 0, 0, 1, KIND.OTHER);
  if (out.due()) yield;
  // the picture
  // the ground is pale (a full-strength ground made the panel one slab of colour across the street)
  const b0 = BILL[Math.floor(r() * BILL.length)];
  let fg = BILL[Math.floor(r() * BILL.length)];
  if (fg === b0) fg = BILL[(BILL.indexOf(b0) + 3) % BILL.length];
  const bm = mix3(b0, [1, 1, 1], 0.55), bmx = Math.max(bm[0], bm[1], bm[2]), bg = [bm[0] / bmx, bm[1] / bmx, bm[2] / bmx];
  const side = r() < 0.5 ? -1 : 1, sx0 = side * w * 0.27, sr = H * 0.34;      // the shape: a disc in one half
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const u = (i + 0.5) / nx * w - w / 2, v = (j + 0.5) / ny * H;
      let c = bg;
      if (Math.hypot(u - sx0, v - H * 0.58) < sr) c = fg;
      else if (v < H * 0.3 && u * side < w * 0.05 && u * side > -w * 0.45 && (i * 7 + j * 3) % 5) c = fg[0] + fg[1] + fg[2] > 2.7 ? b0 : fg;    // lettering, broken so it reads as words
      // (the picture's shape and lettering are one chorus group: they flare on the pale ground)
      if (lit) light(out, x + u, y0 + v, d - 0.02, su, sv, 0.05, c, c === bg ? 0.55 : 0.85, c === bg ? 0 : chorus(id & 7));
      else out(x + u, y0 + v, -(d - 0.02), su, sv, 0.05, c[0] * 0.75, c[1] * 0.75, c[2] * 0.75, 1, 0, 0, 0, 1, KIND.OTHER);
    }
    if (out.due()) yield;
  }
  // floodlights on arms above
  for (const t of [-0.3, 0.3]) {
    strut(so, x + t * w, y0 + H, -(d + 0.1), x + t * w, y0 + H + 0.6, -(d - 1.2), 0.05, steel, 1, 1, KIND.OTHER);
    if (lit) glowPoint(out, x + t * w, y0 + H + 0.55, d - 1.3, [1.0, 0.97, 0.9], 0.12, 0.25, 4);
  }
}

// The river: the water is the ground fill's (waterOut: a level veil). Here: lamps along both banks,
// the far bank's quay wall with its lamps' light on the stone, a low parapet at the near bank's
// edge; the avenues crossing on bridges (a deck on piers standing in the water; streetLights
// carries their lamps across); and moored boats. Every light beyond the near bank is drawn again
// as its image in the water (withMirror), which is all the reflection there is.
// (The reflections were columns of dashes standing just beyond the near bank: they slid with the
// bank as the train passed, not with the lamps they belonged to.)
function* riverLights(ctx, out, L) {
  const Ls = out.L, zA = ctx.zNear, zB = ctx.zFar;
  const inBand = (d) => d >= zA && d < zB;
  const stone = [0.36, 0.35, 0.33];
  for (const { i, wx0 } of cellsAround(ctx, 26, 30)) {
    const B = wetBlock(ctx, L, wx0 + 13), rn = B.rn;
    if (rn >= RIVER_FAR) continue;
    const r = worldRng(ctx, 631, i);
    const x = wx0 + r() * 26 - ctx.x0, lampHere = (i & 1) === 0;
    if (lampHere) {
      if (inBand(rn - 3)) yield* streetLamp(ctx, out, x, rn - 3, { color: SODIUM, pool: true, h: 7 });
      if (inBand(RIVER_FAR + 4)) yield* streetLamp(ctx, withMirror(out, B.lv), x, RIVER_FAR + 4, { color: SODIUM, pool: false, h: 8 });
    }
    // the near bank's edge: a low stone parapet, pale where the quay lamps catch it
    if (inBand(rn)) {
      for (let t = 0; t < 5; t++) {
        const px = wx0 + (t + 0.5) * 26 / 5 - ctx.x0, k = 0.9 + 0.2 * r();
        out(px, groundY(ctx, px, rn) + 0.45, -(rn - 0.4), 26 / 5 * 0.7, 0.5, 0.3, stone[0] * 1.5 * k, stone[1] * 1.45 * k, stone[2] * 1.3 * k, 1, 0, 0, 0, 1, KIND.OTHER);
      }
    }
    // the far bank: a quay wall from the water up to the street, in courses (wet and dark at the
    // foot, a pale coping on top), and under each lamp its light washing down the stone
    if (inBand(RIVER_FAR + 0.5)) {
      const dW = RIVER_FAR + 0.5, np = 6, pw = 26 / np;
      for (let t = 0; t < np; t++) {
        const px = wx0 + (t + 0.5) * pw - ctx.x0, top = groundY(ctx, px, RIVER_FAR + 2) + 0.2, hW = top - B.lv;
        if (hW < 0.6) continue;
        for (let v = 0; v < 2; v++) {
          const k = (v ? 1 : 0.6) * (0.85 + 0.3 * r());
          out(px, B.lv + hW * (v ? 0.68 : 0.22), -dW, pw * 0.64, hW * (v ? 0.24 : 0.2), 0.2, stone[0] * k, stone[1] * k * (v ? 1 : 1.08), stone[2] * k, 1, 0, 0, 0, 1, KIND.OTHER);
        }
        out(px, top + 0.25, -(dW - 0.2), pw * 0.66, Math.max(0.3, 0.0011 * dW), 0.25, 0.52, 0.5, 0.46, 1, 0, 0, 0, 1, KIND.OTHER);
      }
      if (lampHere && Ls.lamps) {
        const top = groundY(ctx, x, RIVER_FAR + 2), hW = top - B.lv;
        light(out, x, top - hW * 0.3, dW - 0.3, 6, hW * 0.42, 0.1, SODIUM, 0.2, MOVE.CHASE);
      }
      // the river walk at the wall's foot, a metre over the water: a pale ledge, and a row of
      // globe lamps close together that chase at the tempo, each with its image in the water (the
      // street's own lamps stand too high over the water for the eye on the viaduct to see theirs:
      // the near quay cuts them off); and vaults in the wall, some lit from inside
      const dP = RIVER_FAR - 3, yP = B.lv + 1.1, mo = withMirror(out, B.lv), GLOBE = [1.0, 0.85, 0.6];
      for (let t = 0; t < 3; t++) out(wx0 + (t + 0.5) * 26 / 3 - ctx.x0, yP - 0.15, -dP, 26 / 3 * 0.64, 0.16, 2.6, 0.46, 0.45, 0.42, 1, 0, 0, 0, 1, KIND.OTHER);
      for (let t = 0; t < 2; t++) {
        const lx = wx0 + 5 + 13 * t - ctx.x0, rg = Math.max(0.22, 0.0011 * dP);
        strut(out, lx, yP, -dP, lx, yP + 3.4, -dP, Math.max(0.06, 0.0005 * dP), [0.2, 0.2, 0.21], 1, 1, KIND.OTHER);
        if (Ls.lamps) {
          glowPoint(mo, lx, yP + 3.7, dP, GLOBE, rg, 0.16, 4, MOVE.CHASE);
          light(out, lx, yP + 1.4, dW - 0.4, 3.2, 1.6, 0.1, GLOBE, 0.14, MOVE.CHASE);               // its light on the wall behind
        }
        const ax = wx0 + 11.5 + 13 * t - ctx.x0, top = groundY(ctx, ax, RIVER_FAR + 2), lit = Ls.signs && r() < 0.3;
        if (top - yP < 4.5) continue;
        if (lit) { const wc = WARM[(((i + t) % WARM.length) + WARM.length) % WARM.length]; light(mo, ax, yP + 1.5, dW - 0.35, 1.7, 1.5, 0.1, wc, 0.9); light(mo, ax, yP + 2.9, dW - 0.35, 1.2, 0.6, 0.1, wc, 0.9); }
        else { out(ax, yP + 1.5, -(dW - 0.3), 1.7, 1.5, 0.15, 0.05, 0.05, 0.06, 1, 0, 0, 0, 1, KIND.OTHER); out(ax, yP + 2.9, -(dW - 0.3), 1.2, 0.6, 0.15, 0.05, 0.05, 0.06, 1, 0, 0, 0, 1, KIND.OTHER); }
      }
    }
    if (out.due()) yield;
  }
  // bridges: every avenue that meets the water crosses it
  for (let j = Math.floor((ctx.x0 - 20) / (3 * CW)) * 3; j * CW < ctx.x0 + ctx.length + 60; j += 3) {
    const cx = crossX(L, j), B = wetBlock(ctx, L, cx), rn = B.rn;
    const x = cx - ctx.x0;
    if (rn >= RIVER_FAR || x < -12 || x > ctx.length + 12) continue;
    const step = 5, deck = [0.5, 0.5, 0.49], pier = [0.3, 0.3, 0.3];
    for (let d = rn - 2 + step / 2; d < RIVER_FAR + 2; d += step) {
      if (!inBand(d)) continue;
      const y = groundY(ctx, x, d);
      for (const s of [-1, 1]) out(x + s * 7.2, y + 1.0, -d, 0.22, 0.55, step * 0.66, deck[0], deck[1], deck[2], 1, 0, 0, 0, 1, KIND.OTHER);   // the parapets
      out(x, y + 0.35, -d, 7.2, 0.2, step * 0.66, 0.2, 0.2, 0.21, 1, 0, 0, 0, 1, KIND.OTHER);                                            // the deck
      for (const s of [-1, 1]) out(x + s * 7.3, y - 0.25, -d, 0.2, 0.5, step * 0.66, 0.24, 0.24, 0.25, 1, 0, 0, 0, 1, KIND.OTHER);       // the girders under its edges
      // a pier every 30 m, standing in the water: two courses, the lower one wet
      if (Math.floor(d / step) % 6 === 0 && d > rn + 6) {
        const hp = y - 0.2 - B.lv;
        if (hp > 0.5) for (let v = 0; v < 2; v++) out(x, B.lv + hp * (v ? 0.72 : 0.24), -d, 6.5, hp * 0.3, 1.3, pier[0] * (v ? 1 : 0.6), pier[1] * (v ? 1 : 0.65), pier[2] * (v ? 1 : 0.6), 1, 0, 0, 0, 1, KIND.OTHER);
      }
      if (out.due()) yield;
    }
  }
  // moored boats (river barges and launches): a hull with a pale gunwale and a raked bow, a
  // wheelhouse with lit windows aft, a masthead lamp and red and green side lamps; their lights
  // lie on the water as their mirror images
  for (const { i, wx0 } of cellsAround(ctx, 170, 30)) {
    const r = worldRng(ctx, 633, i);
    const wx = wx0 + 20 + r() * 130, B = wetBlock(ctx, L, wx), rn = B.rn;
    if (r() > 0.6 || RIVER_FAR - rn < 90) continue;
    const d = rn + 10 + r() * (RIVER_FAR - rn - 40) * 0.6;
    if (!inBand(d)) continue;
    const j3 = Math.round(wx / (3 * CW)) * 3;
    if (Math.abs(wx - crossX(L, j3)) < 30 || riverNear(L, wx - 20) > d - 8 || riverNear(L, wx + 20) > d - 8) continue;     // clear of bridges and of the bank's steps
    const x = wx - ctx.x0, y = B.lv, len = 18 + 14 * r(), bow = i & 1 ? 1 : -1;
    const paint = [[0.16, 0.2, 0.34], [0.34, 0.12, 0.1], [0.14, 0.14, 0.15], [0.12, 0.26, 0.2]][(i >>> 1) & 3];
    const so = withMove(out, MOVE.STILL), lo = withMirror(out, B.lv);
    const nh = Math.max(6, Math.round(len / 2.2)), pl = len / nh;
    for (let t = 0; t < nh; t++) {
      const f = (t + 0.5) / nh * 2 - 1, fb = f * bow;                   // fb: -1 at the stern .. 1 at the bow
      const sheer = 0.5 * smooth(0.45, 1, fb) + 0.12 * smooth(-0.6, -1, fb), beam = 1.7 * (1 - 0.6 * smooth(0.5, 1, fb));
      const hx = x + f * len / 2;
      so(hx, y + 0.55 + sheer * 0.5, -d, pl * 0.7, 0.55 + sheer * 0.5, beam, paint[0], paint[1], paint[2], 1, 0, 0, 0, 1, KIND.OTHER);
      so(hx, y + 0.12, -(d - 0.1), pl * 0.7, 0.14, beam, 0.07, 0.07, 0.08, 1, 0, 0, 0, 1, KIND.OTHER);                       // the dark waterline
      so(hx, y + 1.12 + sheer, -(d - beam * 0.9), pl * 0.66, 0.09, 0.12, 0.62, 0.6, 0.55, 1, 0, 0, 0, 1, KIND.OTHER);        // the gunwale, pale
    }
    const cl = len * 0.3, cx0 = x - bow * len * 0.24, nc = Math.max(3, Math.round(cl / 1.6));
    for (let t = 0; t < nc; t++) {
      const px = cx0 - cl / 2 + (t + 0.5) * cl / nc;
      so(px, y + 2.15, -d, cl / nc * 0.68, 0.95, 1.3, 0.52, 0.5, 0.46, 1, 0, 0, 0, 1, KIND.OTHER);
      so(px, y + 3.2, -d, cl / nc * 0.72, 0.13, 1.45, 0.2, 0.2, 0.22, 1, 0, 0, 0, 1, KIND.OTHER);                             // the wheelhouse roof
    }
    // the hold's hatch covers forward of the wheelhouse
    for (let t = 0; t < 3; t++) so(x + bow * len * (0.02 + 0.12 * t), y + 1.35, -d, len * 0.05, 0.2, 1.2, 0.3, 0.3, 0.3, 1, 0, 0, 0, 1, KIND.OTHER);
    const mx = cx0 + bow * cl * 0.3, rm = Math.max(0.05, 0.0006 * d);
    strut(so, mx, y + 3.2, -d, mx, y + 6.6, -d, rm, [0.42, 0.42, 0.42], 2, 1, KIND.OTHER);
    if (Ls.lamps) {
      const nw = Math.max(3, Math.round(cl / 1.8)), wc = WARM[i & 3], rr = Math.max(0.22, 0.0015 * d);
      for (let t = 0; t < nw; t++) light(lo, cx0 - cl / 2 + (t + 0.5) * cl / nw, y + 2.35, d - 1.4, rr * 1.2, rr * 1.2, 0.05, wc, 0.95);
      glowPoint(lo, mx, y + 6.8, d, [0.95, 0.97, 1.0], rr * 0.8, 0.2, 5);
      glowPoint(lo, x + bow * len * 0.46, y + 1.9, d - 0.6, bow > 0 ? NAV_GREEN : NAV_RED, rr * 0.6, 0.2, 4);
      light(out, x + bow * len * 0.1, y + 1.6, d - 1.3, len * 0.22, 0.5, 0.1, wc, 0.14);                                       // the wheelhouse's light on the deck
    }
    if (out.due()) yield;
  }
}

function* near(ctx, emit) {
  // lamps and pools are a fixed cost, so small budgets coarsen the buildings a little more
  const out = makeOut(ctx, emit, { detailK: ctx.count < 0.5 * 57000 ? 1.75 : 1.5 });
  const Ls = lightState(ctx, out);
  const L = layout(ctx);
  const dz = ctx.dials || {};
  const cap = ctx.count * 0.7;
  out.limit = ctx.count * 0.78;
  const pattern = Ls.night > 0.3 ? windowPattern(ctx, dz.logic || 0) : null;   // a pattern of lights needs the dark
  yield* streetLights(ctx, out, L, ctx.zNear, ctx.zFar, false);
  yield* riverLights(ctx, out, L);
  yield* streetCars(ctx, out, L, ctx.zNear, ctx.zFar);
  yield* streetTraffic(ctx, out, L);
  yield* trafficSignals(ctx, out, L);
  yield* repeatingShop(ctx, out, L, dz.logic || 0);
  // blocks, nearest rows first (they matter most); trees after
  const ja = Math.floor((ctx.x0 - 60) / CW) - 1, jb = Math.floor((ctx.x0 + ctx.length + 60) / CW) + 1;
  for (let k = 0; k + 1 < L.rows.length && L.rows[k].D < ctx.zFar; k++) {
    for (let j = ja; j <= jb; j++) {
      // past the cap only blocks across the chunk's ends are drawn: their neighbour draws its half
      // of them whatever its own count, so a building at a seam is never left half built
      if (out.n > cap && !acrossEnds(ctx, crossX(L, j), crossX(L, j + 1))) continue;
      if ((dz.logic || 0) > 0 && k === 0 && repeatingStretch(ctx, (crossX(L, j) + crossX(L, j + 1)) / 2, dz.logic)) continue;
      yield* nearBlock(ctx, out, L, k, j, { k: 1.0, cap, pattern });
    }
  }
  yield* streetTrees(ctx, out, L, ctx.zNear, ctx.zFar);
  out.limit = Infinity;
  yield* fillGround(ctx, riverAt(L, ctx.x0) || riverAt(L, ctx.x0 + ctx.length) ? waterOut(ctx, out, L) : out, { power: 1.4, cover: 3.4, slope: false, color: (wx, d, rng) => groundColor(L, wx, d, rng) });
}

// ---------------------------------------------------------------------------------------------
// Mid: the mass of the city
// ---------------------------------------------------------------------------------------------
function* midBuildings(ctx, out, L, cap, pattern, dz) {
  for (let k = 0; k + 1 < L.rows.length; k++) {
    const q = L.rows[k], qn = L.rows[k + 1];
    if (q.D < ctx.zNear) continue;          // a row starting in the near band is the near band's
    if (q.D >= ctx.zFar) break;
    const da = q.D + q.w / 2 + 3, db = qn.D - qn.w / 2 - 3;
    if (db - da < 12) continue;
    const P = Math.round(32 + 0.022 * q.D);
    for (const { i, wx0 } of cellsAround(ctx, P, 40)) {
      const r = worldRng(ctx, 701, k, i);
      // at small budgets, fewer buildings rather than every building in too few splats
      if (r() < 0.12 + 0.3 * (1 - Math.min(1, out.density * 2))) continue;
      const cx = wx0 + P / 2;
      const ja = Math.round(cx / (3 * CW)) * 3;
      if (Math.abs(cx - crossX(L, ja)) < crossW(ja) / 2 + P * 0.35) continue;     // keep the avenues open
      const dt = downtown(L, cx);
      const fd = smooth(300, 2800, q.D);
      // behind a low district the city stays low out to a kilometre or so (the skyline shows over
      // it); downtown it stands half as high again close in
      let storeys = (5 + 7 * fd + 6 * r() * (0.5 + fd)) * lerp(lerp(0.5, 1, smooth(0, 0.4, dt)), 1, smooth(700, 1900, q.D)) * (1 + 0.5 * smooth(0.6, 1, dt) * (1 - fd));
      if (r() < 0.03 + 0.3 * dt) storeys *= 1.8 + 1.6 * r() * (0.4 + dt);        // towers, mostly downtown
      if ((dz.scale || 0) > 0 && r() < 0.02 * dz.scale) storeys *= 6;              // impossibly tall
      const h = storeys * 3.2;
      const w = P * (0.55 + 0.4 * r()), dep = Math.min(db - da, 14 + 30 * r());
      const d = da + dep / 2 + r() * Math.max(0, (db - da) - dep) * 0.3;
      if (out.n > cap && !acrossEnds(ctx, cx - w / 2, cx + w / 2)) continue;   // see near()
      if (d < ctx.zNear - 10 || d > ctx.zFar + 50) continue;
      if (inRiver(L, cx, d - dep / 2) || inRiver(L, cx, d + dep / 2)) continue;
      const mat = r() < 0.35 ? BRICK : CONCRETE;
      const id = hashInts(L.ws, 701, k, i);
      const tall = h > 70;
      // beyond the river the first rows' lights lie on the water (the near quay's edge cuts off
      // the images of anything further or higher, as it would)
      const mB = d < 800 ? wetBlock(ctx, L, cx) : null;
      yield* cityBlock(ctx, mB && mB.rn < RIVER_FAR ? withMirror(out, mB.lv) : out, cx - ctx.x0, d, {
        w, dep, h, id, wall: mat[Math.floor(r() * mat.length)], k: 1.0, minS: 0.4, bayW: tall ? 3 : 2.8, floorH: 3.2,
        lit: out.L.lit * (tall ? 0.75 : 1), pattern, dark: false, kind: h > 600 ? KIND.SURREAL : KIND.BUILDING,
        fade: h > 600,
      });
      const x = cx - ctx.x0, top = groundY(ctx, x, d) + h;
      // red aircraft warning lamps on the tall ones; signs on a few roofs
      if (tall && (out.L.night > 0.1)) glowPoint(out, x, top + 1.5, d - dep / 2, RED, Math.max(0.5, 0.0024 * d), 0.22);
      if (!tall && r() < 0.2 && out.L.signs) {
        const nc = NEON[Math.floor(r() * NEON.length)];
        const sw = w * (0.4 + 0.4 * r()), ns = Math.max(3, Math.round(sw / Math.max(0.8, 0.004 * d)));
        for (let s = 0; s < ns; s++) light(out, x - sw / 2 + (s + 0.5) * sw / ns, top + 2.2, d - dep / 2, sw / ns * 0.45, Math.max(0.7, 0.002 * d), 0.1, nc, 0.95, chorus((id >>> 5) & 7));
        light(out, x, top + 2.2, d - dep / 2 + 0.2, sw * 0.6, Math.max(2, 0.006 * d), 0.5, nc, 0.12);
      }
      // crown and corner strips, steam (their own rng: the layout's draws above stay as they were)
      yield* towerDress(ctx, out, x, d, w, dep, h, top, id, tall);
      if (out.due()) yield;
    }
  }
}

// A tower's dressing. Coloured LED strips along the top and, on some, up the front corners (the
// lights that make a skyline more than warm windows: what the mid band's hue turn shows best on);
// and on some roofs a plume of steam from the plant, billowing on its own clock (MOVE.VAPOUR). The
// steam is a natural colour: by night the tint leaves it a dim grey, lighter than the sky behind.
const CROWN = [[1.0, 0.16, 0.55], [0.18, 0.86, 1.0], [0.72, 0.3, 1.0], [0.3, 0.45, 1.0], [0.45, 1.0, 0.4], [1.0, 0.9, 0.2], [1.0, 1.0, 1.0], [1.0, 0.32, 0.12]];
function* towerDress(ctx, out, x, d, w, dep, h, top, id, tall) {
  const r = makeRng(hashInts(id, 77));
  const Ls = out.L, df = d - dep / 2 - 0.15;
  if (Ls.signs && r() < (tall ? 0.55 : h > 35 ? 0.1 : 0.03)) {
    const c = CROWN[Math.floor(r() * CROWN.length)], th = Math.max(0.25, 0.0013 * d), su = Math.max(0.7, 0.004 * d);
    const n = Math.max(3, Math.ceil(w / (1.3 * su)));
    // (a crown is one chorus group, so the towers' crowns flare in turns on the hats; a corner
    // strip is dealt all eight groups by height, so the lit part of it jumps up and down the tower)
    const cg = id & 7;
    for (let i = 0; i < n; i++) light(out, x - w / 2 + (i + 0.5) * w / n, top - th * 1.2, df, w / n * 0.68, th, 0.1, c, 0.95, chorus(cg));
    if (r() < 0.3) {
      // up both front corners, from a quarter of the way up
      const y0 = top - h * 0.75, m = Math.max(3, Math.ceil(h * 0.75 / (1.3 * su)));
      for (const s of [-1, 1]) for (let j = 0; j < m; j++) light(out, x + s * (w / 2 - 0.2), y0 + (j + 0.5) * (top - y0) / m, df, th, (top - y0) / m * 0.68, 0.1, c, 0.9, chorus(cg + 1 + Math.floor(j * 7 / m)));
    }
    light(out, x, top - th * 2, df + 0.3, w * 0.55, Math.max(1.5, 0.005 * d), 0.5, c, 0.08);     // the glow on the wall under it
  }
  if (r() < 0.16 && d < 2800) {
    const R0 = Math.max(2.5, 0.0045 * d), lean = (r() < 0.5 ? -1 : 1) * (0.3 + 0.4 * r());
    const px = x + (r() - 0.5) * w * 0.5, pd = d + (r() - 0.5) * dep * 0.4;
    for (let k = 0; k < 6; k++) {
      const R = R0 * (1 + 0.4 * k), c = 0.72 + 0.06 * r();
      out(px + lean * R0 * k * 0.9, top + R0 * 0.8 + k * R0 * 1.1, -pd, R * 0.9, R * 0.75, R * 0.8, c, c * 0.97, c * 0.95, 0.5 * (1 - k / 7), 0, 0, 0, 1, KIND.OTHER, MOVE.VAPOUR);
    }
  }
}

function* mid(ctx, emit) {
  const out = makeOut(ctx, emit, { detailK: 2.6 });
  const Ls = lightState(ctx, out);
  const L = layout(ctx);
  const dz = ctx.dials || {};
  const cap = ctx.count * 0.7;
  out.limit = ctx.count * 0.78;
  const pattern = Ls.night > 0.3 ? windowPattern(ctx, dz.logic || 0) : null;   // a pattern of lights needs the dark
  yield* skyOver(ctx, out, dz);        // first: a few dozen splats that must never be squeezed out
  yield* streetLights(ctx, out, L, ctx.zNear, ctx.zFar, true);
  yield* riverLights(ctx, out, L);
  // cranes over building sites
  for (const { i, wx0 } of cellsAround(ctx, 420, 60)) {
    const r = worldRng(ctx, 711, i);
    if (r() > 0.4) continue;
    const d = 400 + r() * 2200;
    yield* crane(ctx, out, wx0 + r() * 420 - ctx.x0, d, 45 + 35 * r(), 40 + 30 * r(), r, i & 3);
  }
  // the floating blocks before the buildings: drawn after them, the splat limit could cut one
  if ((dz.topology || 0) > 0) yield* floatingBlocks(ctx, out, L, dz.topology);
  yield* midBuildings(ctx, out, L, cap, pattern, dz);
  out.limit = Infinity;
  let wet = false;
  for (let x = ctx.x0; x <= ctx.x0 + ctx.length && !wet; x += CW / 2) wet = riverAt(L, x);
  yield* fillGround(ctx, wet ? waterOut(ctx, out, L) : out, { power: 1.2, cover: 3, maxR: 0.05, color: (wx, d, rng) => groundColor(L, wx, d, rng) });
}

// ---------------------------------------------------------------------------------------------
// Far: the skyline, the carpet of lights, hills dotted with lights, and the glow over it all
// ---------------------------------------------------------------------------------------------
const FCELL = 9000;
function skylineIn(ctx, i) {
  const r = worldRng(ctx, 801, i);
  if (r() > 0.85) return null;
  return { cx: (i + 0.2 + 0.6 * r()) * FCELL, cd: 4600 + r() * 3000, R: 900 + 900 * r(), n: 14 + Math.floor(r() * 24), seed: hashInts(worldSeed(ctx), 801, i) };
}

// A far tower: dark body as a few splats, sparse window lights, a red lamp on top.
function* farTower(ctx, out, x, d, w, h, id, opts = {}) {
  const r = makeRng(id);
  const y0 = groundY(ctx, x, d) - 2;
  const s = Math.max(4, 0.0042 * d / Math.sqrt(Math.min(1, out.density)));
  const col = shade(CONCRETE[Math.floor(r() * CONCRETE.length)], 0, 0, 1, 0.6, 0.45);
  const kind = opts.kind != null ? opts.kind : KIND.BUILDING;
  const nx = Math.max(1, Math.round(w / (s * 1.5)));
  const fade = opts.fade ? (t) => 1 - smooth(0.25, 1, t) : () => 1;
  // The top, as on the near blocks: these were a few rows of big splats with no edge at all, a
  // soft dome some tens of metres deep, and the window lights ran up into it. A tower that does
  // not fade gets a dark parapet band, the rows stop under it (the top one level and flattened)
  // and the lights stop below. The impossible towers keep thinning out into the sky.
  const capped = !opts.fade;
  const ny = capped ? Math.max(2, Math.round(h / (s * 1.05))) : Math.max(1, Math.round(h / (s * 1.5)));
  const T = capped ? Math.min(0.3 * h, Math.max(0.5 * h / ny, 2 * d / 1158)) : 0;
  const hb = h - T;
  if (capped) {
    const su = w / nx * 0.72, c = mul3(col, 0.6);
    for (let i = 0; i < nx; i++) for (let k = 0; k < 3; k++) out(x - w / 2 + (i + 0.5) * w / nx, y0 + hb + (k + 0.5) * T / 3, -(d - 0.5), su, T / 3 * 0.72, s * 0.3, c[0], c[1], c[2], 1, 0, 0, 0, 1, kind);
  }
  for (let j = 0; j < ny; j++) {
    const top = capped && j === ny - 1;
    const t = (j + 0.5) / ny;
    const f = fade(t);
    if (f <= 0.02) break;
    for (let i = 0; i < nx; i++) {
      out(x - w / 2 + (i + 0.5) * w / nx, y0 + t * hb, -d, w / nx * 0.7, hb / ny * (top ? 0.4 : 0.7), s * 0.3, col[0], col[1], col[2], f, 0, 0, 0, 1, kind);
    }
    if (out.due()) yield;
  }
  // window lights: a grid of cells, each about 0.003 d across, lit at a fraction of the night share
  const L = out.L;
  const cs = Math.max(6, 0.004 * d);
  const hw = capped ? hb - cs * 0.35 : h;     // the lights' own height stops under the parapet
  const cx = Math.max(1, Math.round(w / cs)), cy = Math.max(1, Math.round(hw / cs));
  const lit = L.lit * (opts.litK || 0.55);
  for (let j = 0; j < cy; j++) {
    const t = (j + 0.5) / cy, f = fade(t);
    if (f <= 0.02) break;
    for (let i = 0; i < cx; i++) {
      const hh = hashInts(id, i, j);
      const u = (hh & 65535) / 65536;
      let on = opts.pattern && (id % 3) === 0 ? opts.pattern(i, j, cx, cy, 0) : null;
      if (on == null) on = u < lit;
      if (!on) continue;
      light(out, x - w / 2 + (i + 0.5) * w / cx, y0 + t * hw, d - 1, cs * 0.26, Math.min(cs * 0.24, hw / cy * 0.3), 1, winColor((hh >>> 16) / 65536), 0.85 * f);
    }
    if (out.due()) yield;
  }
  if (L.night > 0.1 && !opts.fade) glowPoint(out, x, y0 + h + 3, d - 2, RED, Math.max(3, 0.0028 * d), 0.25, 4);
  // a third of the skyline's towers wear a coloured crown (see towerDress)
  if (L.signs && capped && r() < 0.34) {
    const c = CROWN[Math.floor(r() * CROWN.length)], n = Math.max(2, Math.round(w / (s * 1.2)));
    for (let i = 0; i < n; i++) light(out, x - w / 2 + (i + 0.5) * w / n, y0 + hb - T * 0.2, d - 1.5, w / n * 0.66, Math.max(1.6, 0.0013 * d), 1, c, 0.9);
  }
}

function* far(ctx, emit) {
  const out = makeOut(ctx, emit);
  const Ls = lightState(ctx, out);
  const L = layout(ctx);
  const dz = ctx.dials || {};
  const ws = worldSeed(ctx);
  const pattern = Ls.night > 0.3 ? windowPattern(ctx, dz.logic || 0) : null;   // a pattern of lights needs the dark
  out.limit = ctx.count * 0.75;
  yield* skyOver(ctx, out, dz);        // first: a few dozen splats that must never be squeezed out
  // the skyline: clusters of towers
  for (let i = Math.floor((ctx.x0 - 3000) / FCELL); i <= Math.floor((ctx.x0 + ctx.length + 3000) / FCELL); i++) {
    const sk = skylineIn(ctx, i);
    if (!sk) continue;
    const r = makeRng(sk.seed);
    for (let t = 0; t < sk.n; t++) {
      const a = r.gauss() * 0.5, b = r.gauss() * 0.35;
      const wx = sk.cx + a * sk.R, d = clamp(sk.cd + b * sk.R, 3200, 13000);
      const core = Math.exp(-(a * a + b * b) * 2);
      const h = (60 + 240 * core * (0.4 + 0.6 * r())) * (0.7 + 0.6 * r());
      const w = 30 + 35 * r();
      yield* farTower(ctx, out, wx - ctx.x0, d, w, h, hashInts(sk.seed, t), { pattern });
    }
    // the glow over downtown, at night only
    if (Ls.night > 0.5) {
      for (let g = 0; g < 4; g++) {
        const gx = sk.cx + (r() - 0.5) * sk.R - ctx.x0, gd = sk.cd + (r() - 0.5) * 600;
        light(out, gx, groundY(ctx, gx, gd) + 150 + 250 * r(), gd, sk.R * 0.9, 320, 200, [1.0, 0.58, 0.32], 0.045 * Ls.night);
      }
    }
  }
  // the carpet: low blocks as dark lumps and clusters of window lights, thinning with distance
  const cs = 260;
  const carpetN = Math.round(ctx.count * 0.3);
  const rng = ctx.rng;
  for (let n = 0; n < carpetN; n++) {
    // world-hashed points so the carpet does not shimmer across chunk seams
    const gx = Math.floor(rng() * (ctx.length / cs + 2)) + Math.floor(ctx.x0 / cs) - 1;
    const sub = Math.floor(rng() * 4096);
    const h = hashInts(ws, 811, gx, sub);
    const wx = gx * cs + ((h & 1023) / 1024) * cs;
    const u = ((h >>> 10) & 4095) / 4096;
    const d = ctx.zNear * Math.pow(ctx.zFar / ctx.zNear, Math.pow(u, 1.3));
    const x = wx - ctx.x0;
    if (x < 0 || x >= ctx.length) continue;
    const urban = clamp(1.25 - smooth(5000, 11000, d) + 0.5 * (noise2(wx / 3000, d / 3000, ws + 21) - 0.5), 0, 1);
    if (((h >>> 22) & 1023) / 1024 > urban) continue;
    const y = groundY(ctx, x, d);
    const c = winColor(((h >>> 3) & 255) / 256);
    const sodium = (h & 7) < 2;
    if (Ls.lit > 0.08 || Ls.lamps) {
      const rr = (0.0016 + 0.0012 * (((h >>> 14) & 255) / 256)) * d;
      light(out, x, y + 4 + 30 * (((h >>> 5) & 63) / 64) * (1 - smooth(4000, 9000, d)), d, rr, rr * 0.8, rr, sodium ? SODIUM : c, 0.55 + 0.4 * u);
    } else {
      const g = shade(CONCRETE[(h >>> 4) % CONCRETE.length], 0, 0, 1, 0.6, 0.4);
      out(x, y + 10, -d, 0.004 * d, 0.002 * d, 0.004 * d, g[0], g[1], g[2], 1, 0, 0, 0, 1, KIND.BUILDING);
    }
    if (out.due()) yield;
  }
  // a low horizon glow along the whole city at night
  if (Ls.night > 0.5) {
    for (const { i, wx0 } of cellsAround(ctx, 1500, 800)) {
      const r = worldRng(ctx, 821, i);
      const d = 7000 + r() * 4000;
      light(out, wx0 + 750 - ctx.x0, groundY(ctx, wx0 + 750 - ctx.x0, d) + 60, d, 1400, 140, 400, [1.0, 0.6, 0.34], 0.035 * Ls.night);
    }
  }
  if ((dz.scale || 0) > 0) yield* impossibleTowers(ctx, out, dz.scale, pattern);
  if ((dz.topology || 0) > 0) yield* hangingCity(ctx, out, dz.topology);
  out.limit = Infinity;
  yield* fillGround(ctx, out, {
    power: 1.0, cover: 2.6, maxR: 0.03,
    color: (wx, d, rng) => jitter(mix3([0.2, 0.2, 0.2], [0.18, 0.2, 0.15], smooth(6000, 11000, d)), rng, 0.1),
  });
}

// ---------------------------------------------------------------------------------------------
// The sky over the city: airliners, a helicopter, an airship, searchlights
// ---------------------------------------------------------------------------------------------
// Nothing up here moves or blinks by itself (a light has no motion class to spare: on a light,
// those numbers mean traffic). A craft hangs where it is and drifts back as the train goes by,
// slowly, which is how a distant aircraft looks from a train; its lights twinkle with the treble
// and swell with the beat like every other light.
//
// Places are chosen in the frame, not in the air: (y - eye) / d is a thing's height on screen, the
// same for the whole pass. The towers reach about 0.17 and the window frame cuts in at about 0.42,
// so craft keep between 0.18 and 0.39 (a true three-degree approach would be lost behind the
// skyline). The helicopter and the airship keep under 0.28, below where the overhead line's
// wires swing.
// Sizes come from distance as the lamps' do: a light's core never much under a pixel, a wingspan
// never under about 0.009 d, so far off a plane is a few pixels of white, red and green that stay
// apart. The lights are on at every hour; searchlight beams, the helicopter's cone and the glow
// inside the airship wait for the night.
//
// One schedule, a pure function of the world seed (skyTraffic), says what is where; each band
// draws the craft whose centre lies in it, before anything that the splat limit could cut.
// How full the sky gets is set there, in metres of line: a far thing stays in view for some
// 1.7 d of travel, so the far cells are long and hold one thing each.
const EYE = 2.6;
const NAV_RED = [1.0, 0.1, 0.06], NAV_GREEN = [0.12, 1.0, 0.42], NAV_WHITE = [0.94, 0.97, 1.0];
const LANDING = [1.0, 0.97, 0.9], CABIN = [1.0, 0.86, 0.62], BEAM = [0.84, 0.92, 1.0];
const SKY_FAR = 12000;      // one approach line, or up to two high airliners and a low one, per cell
const SKY_LOW = 4500;       // at most one helicopter or airship per cell

function skyTraffic(ctx, a, b, dz) {
  const ws = worldSeed(ctx), res = [];
  const topo = (dz && dz.topology) || 0, logic = (dz && dz.logic) || 0;
  // Far cells. Half hold a line of airliners on approach: three to five on one straight line in
  // space (so they stay in line on screen all the way past), coming down towards the line, the
  // leader low, near and large over the mid city, each one behind it higher and smaller. The other
  // half hold none, one or two single airliners, high up, crossing, and most of them one more low
  // and near over the mid city: side on, with its row of cabin windows, or coming in alone. (A visit
  // to the city lasts one piece of music, some 7 km of line: this is what brings a near airliner
  // to more than half of them.)
  for (let i = Math.floor((a - 7000) / SKY_FAR); i <= Math.floor((b + 7000) / SKY_FAR); i++) {
    const r = makeRng(hashInts(ws, 941, i));
    if (r() < 0.5) {
      const dir = r() < 0.5 ? -1 : 1, n = 3 + Math.floor(r() * 2.6);
      const d0 = 750 + 700 * r(), d1 = 8000 + 2500 * r();
      const y0 = EYE + d0 * (0.18 + 0.04 * r()), y1 = EYE + d1 * (0.33 + 0.06 * r());
      const x0 = (i + 0.3 + 0.4 * r()) * SKY_FAR, dX = dir * (3000 + 2500 * r());
      const hl = Math.hypot(dX, d1 - d0);
      const h = [-dX / hl, 0, (d1 - d0) / hl];          // level, nose down the line of approach
      for (let k = 0; k < n; k++) {
        const d = d0 * Math.pow(d1 / d0, k / (n - 1)), t = (d - d0) / (d1 - d0);
        res.push({ type: 'liner', x: x0 + dX * t, y: y0 + (y1 - y0) * t, d, h, landing: true, group: 'approach', id: hashInts(ws, 943, i, k) });
      }
    } else {
      for (let s = 0; s < 2; s++) {
        const p = r(), fx = r(), fd = r(), fr = r(), fa = r(), dir = r() < 0.5 ? -1 : 1;
        if (p > 0.6) continue;
        const d = 4200 + 7300 * fd, ang = (fa - 0.5) * 0.6;
        res.push({ type: 'liner', x: (i + (s + 0.15 + 0.7 * fx) / 2) * SKY_FAR, y: EYE + d * (0.25 + 0.13 * fr), d, h: [dir * Math.cos(ang), 0, Math.sin(ang)], landing: false, group: 'single', id: hashInts(ws, 945, i, s) });
      }
      const p = r(), fx = r(), fd = r(), fr = r(), fa = r(), dir = r() < 0.5 ? -1 : 1, landing = r() < 0.4;
      if (p < 0.7) {
        const d = 750 + 750 * fd, ang = landing ? 0.9 + 0.4 * fa : (fa - 0.5) * 0.5;      // the nose's swing from the line of the track towards it
        res.push({ type: 'liner', x: (i + 0.2 + 0.6 * fx) * SKY_FAR, y: EYE + d * (0.19 + 0.07 * fr), d, h: [dir * Math.cos(ang), 0, Math.sin(ang)], landing, group: 'low', id: hashInts(ws, 945, i, 2) });
      }
    }
  }
  // Low cells: a helicopter over the towers of the mid city (nine cells in twenty), or an airship
  // further back (one in five).
  for (let i = Math.floor((a - 900) / SKY_LOW); i <= Math.floor((b + 900) / SKY_LOW); i++) {
    const r = makeRng(hashInts(ws, 947, i));
    const u = r(), x = (i + 0.2 + 0.6 * r()) * SKY_LOW, dir = r() < 0.5 ? -1 : 1, id = hashInts(ws, 949, i);
    if (u < 0.45) {
      const d = 420 + 600 * r();
      res.push({ type: 'heli', x, y: EYE + d * (0.2 + 0.08 * r()), d, dir, yaw: 0.2 + 0.4 * r(), id });
    } else if (u < 0.65) {
      const d = 900 + 900 * r(), y = EYE + d * (0.2 + 0.06 * r()), len = Math.max(120, 0.11 * d);
      res.push({ type: 'blimp', x, y, d, dir, len, id });
      // logic: the same airship twice more behind it, each copy a little more wrong
      if (logic > 0) for (let k = 1; k <= 2; k++) res.push({ type: 'blimp', x: x - dir * k * len * 1.3, y: y + k * len * 0.07, d, dir, len: len * (1 - 0.17 * k), id, wrong: k, surreal: true });
    }
  }
  // Searchlights: three or four beams fanned out from a roof in front of one skyline in three.
  for (let i = Math.floor((a - 2500) / FCELL); i <= Math.floor((b + 2500) / FCELL); i++) {
    const sk = skylineIn(ctx, i);
    if (!sk) continue;
    const r = makeRng(hashInts(ws, 951, i));
    if (r() > 0.36) continue;
    res.push({ type: 'beams', x: sk.cx + (r() - 0.5) * sk.R * 0.5, d: sk.cd - 250 - 300 * r(), n: 3 + Math.floor(r() * 1.6), id: hashInts(ws, 953, i) });
  }
  // topology: a holding stack you can see, ten airliners nose to tail down a corkscrew
  if (topo > 0) {
    for (let i = Math.floor((a - 2500) / 15000); i <= Math.floor((b + 2500) / 15000); i++) {
      const r = makeRng(hashInts(ws, 959, i));
      if (r() > 0.4 * topo) continue;
      const cx = (i + 0.2 + 0.6 * r()) * 15000, cd = 6200 + 2300 * r(), R = 650 + 350 * r(), th0 = r() * 6.283, sense = r() < 0.5 ? -1 : 1;
      for (let k = 0; k < 10; k++) {
        const th = th0 + sense * k * 1.05, d = cd + R * Math.sin(th);
        // heading: down the corkscrew, the way of falling k
        res.push({ type: 'liner', x: cx + R * Math.cos(th), y: EYE + d * (0.19 + 0.2 * k / 9), d, h: [sense * Math.sin(th), 0, sense * Math.cos(th)], landing: true, surreal: true, group: 'stack', id: hashInts(ws, 961, i, k) });
      }
    }
  }
  return res.filter((c) => c.x >= a && c.x < b);
}

// Everything in the sky that this chunk's band owns.
function* skyOver(ctx, out, dz) {
  const m = 2800;         // the widest thing (a searchlight beam leaning over) reaches this far along the line
  for (const c of skyTraffic(ctx, ctx.x0 - m, ctx.x0 + ctx.length + m, dz)) {
    if (c.d < ctx.zNear || c.d >= ctx.zFar) continue;
    if (c.type === 'liner') airliner(ctx, out, c);
    else if (c.type === 'heli') helicopter(ctx, out, c);
    else if (c.type === 'blimp') blimp(ctx, out, c);
    else searchlights(ctx, out, c);
    if (out.due()) yield;
  }
  if (globalThis.__nightcitySky) globalThis.__nightcitySky(ctx, out.n);    // for scripts: how many splats the sky took
}

// An emitter that tags every splat MOVE.STILL (for the craft's bodies: rigid, nothing on the beat);
// the lamps and lit windows go through the plain out and keep the beat as lights do.
function stillOut(out) {
  const m = (x, y, z, sx, sy, sz, r, g, b, o, qx, qy, qz, qw, kind) => out(x, y, z, sx, sy, sz, r, g, b, o, qx, qy, qz, qw, kind, MOVE.STILL);
  m.due = out.due; m.left = out.left; m.density = out.density; m.detailK = out.detailK; m.ctx = out.ctx; m.L = out.L;
  return m;
}
// A craft's lamp at p ([x, y, z]). By day it is still lit, but small and without its halo.
function glowAt(out, p, c, r, halo, hk) {
  const day = out.L && out.L.night < 0.3;
  glowPoint(out, p[0], p[1], -p[2], c, day ? r * 0.7 : r, day ? 0 : halo, hk);
}
// A beam of light from a to b ([x, y, z]), r0 wide at a and r1 at b, fading from o0 to o1: a few
// long, soft light splats that overlap by half, so it is one shaft and not a row of them.
function beam(out, a, b, r0, r1, o0, o1, c, n) {
  for (let i = 0; i < n; i++) {
    const t0 = (i - 0.3) / n, t1 = (i + 1.3) / n, t = (i + 0.5) / n;
    strut(out, lerp(a[0], b[0], t0), lerp(a[1], b[1], t0), lerp(a[2], b[2], t0), lerp(a[0], b[0], t1), lerp(a[1], b[1], t1), lerp(a[2], b[2], t1),
      r0 + (r1 - r0) * t, c, 1, o0 + (o1 - o0) * t * (2 - t), KIND.LIGHT);
  }
}

// An airliner. At night it is its lights: red on the port wingtip and green on the starboard
// (which is on which side of the frame follows from the heading), white at the tail, a red beacon
// on the roof, and, coming in to land towards the line, the white landing lights that outshine
// the rest. The body is drawn too, pale and plain: it goes nearly black with the night tint and
// shows against the glow over the city. c: { x (world), y, d, h (unit heading [x, y, z]), landing, len }
function airliner(ctx, out, c) {
  const d = c.d, x = c.x - ctx.x0, y = c.y, z = -d, [hx, hy, hz] = c.h;
  const L = c.len || Math.max(62, 0.009 * d), span = L * 0.94;      // half as large again as life, and never a speck
  if (x < -L || x > ctx.length + L) return;
  const hl = Math.hypot(hx, hz) || 1, rx = -hz / hl, rz = hx / hl;   // the starboard side
  // a point f metres ahead of the middle, s to starboard, u up
  const P = (f, s, u) => [x + hx * f + rx * s, y + hy * f + u, z + hz * f + rz * s];
  const body_ = stillOut(out);
  const S = (p, q, r, col, n, kind) => strut(body_, p[0], p[1], p[2], q[0], q[1], q[2], r, col, n, 1, kind);
  const kind = c.surreal ? KIND.SURREAL : KIND.OTHER;
  const body = [0.62, 0.64, 0.68], under = [0.42, 0.44, 0.48];
  const rf = Math.max(L * 0.03, 0.0005 * d), rw = Math.max(L * 0.011, 0.0004 * d);
  const big = L / d > 0.02;                 // enough pixels for more than a few lights
  S(P(-L * 0.5, 0, 0), P(L * 0.5, 0, 0), rf, body, big ? 6 : 3, kind);
  for (const s of [-1, 1]) {
    S(P(L * 0.08, s * rf * 0.5, -rf * 0.4), P(-L * 0.14, s * span / 2, rf * 0.2), rw, under, big ? 4 : 2, kind);
    if (!big) continue;
    S(P(-L * 0.42, 0, rf * 0.3), P(-L * 0.5, s * span * 0.19, rf * 0.3), rw * 0.8, under, 2, kind);       // tailplane
    S(P(L * 0.1, s * span * 0.17, -rf * 1.25), P(-L * 0.0, s * span * 0.17, -rf * 1.25), rf * 0.5, under, 1, kind);   // engine
  }
  if (big) S(P(-L * 0.38, 0, rf * 0.6), P(-L * 0.5, 0, rf * 0.6 + L * 0.13), rw * 1.2, body, 2, kind);   // fin
  // Lights get smaller in the frame with distance, but slowly (about 2 px across the core at 1 km,
  // 1.3 px at 10 km; the landing lights 4.5 px and 2 px): a line of approach then reads as depth.
  const km = d / 1000;
  const rn = Math.max(L * 0.014, 0.0017 * d * Math.pow(km, -0.19));
  glowAt(out, P(-L * 0.14, -span / 2, rf * 0.2), NAV_RED, rn, 0.2, 4);
  glowAt(out, P(-L * 0.14, span / 2, rf * 0.2), NAV_GREEN, rn, 0.2, 4);
  if (hz < 0.6) glowAt(out, P(-L * 0.52, 0, rf * 0.5), NAV_WHITE, rn * 0.9, 0.18, 4);       // head on, the tail light is out of sight
  if (big || !c.landing) glowAt(out, P(L * 0.12, 0, rf * 1.5), NAV_RED, rn * 0.7, 0.15, 3);
  if (c.landing && hz > 0.2) {
    // (well forward, so that the dark body never stands between them and the window)
    const rl = Math.max(L * 0.03, 0.0039 * d * Math.pow(km, -0.35));
    if (big) {
      for (const s of [-1, 1]) glowAt(out, P(L * 0.2, s * span * 0.13, -rf * 0.6), LANDING, rl, 0.24, 4.5);
      glowAt(out, P(L * 0.5, 0, -rf * 1.5), LANDING, rl * 0.6, 0.22, 4);                     // the nose leg
    } else glowAt(out, P(L * 0.54, 0, -rf), LANDING, rl * 1.1, 0.3, 6);
  }
  // the cabin: a line of lit windows down each side
  if (big) {
    const rc = Math.max(L * 0.005, 0.0007 * d);
    for (const s of [-1, 1]) {
      const a = P(-L * 0.34, s * rf * 0.95, rf * 0.25), b = P(L * 0.37, s * rf * 0.95, rf * 0.25);
      strut(out, a[0], a[1], a[2], b[0], b[1], b[2], rc, CABIN, 8, 0.85, KIND.LIGHT);
    }
  }
}

// A helicopter low over the towers, three quarters on, its searchlight slanting down to the roofs.
// Drawn large (never under 24 m long, and 4% of its distance): cabin, tail boom and fin, rotor
// mast and four still blades, skids; one side light, the tail light, a beacon under the belly.
// c: { x (world), y, d, dir (+1 nose towards +x), yaw (how far the nose swings towards the line) }
function helicopter(ctx, out, c) {
  const d = c.d, x = c.x - ctx.x0, y = c.y, z = -d;
  const len = Math.max(24, 0.04 * d), u = len / 11.5;
  if (x < -len * 8 || x > ctx.length + len * 8) return;
  const fx = c.dir * Math.cos(c.yaw), fz = Math.sin(c.yaw), rx = -fz, rz = fx;
  const P = (f, s, v) => [x + (fx * f + rx * s) * u, y + v * u, z + (fz * f + rz * s) * u];
  const body_ = stillOut(out);
  const S = (p, q, r, col, n) => strut(body_, p[0], p[1], p[2], q[0], q[1], q[2], r, col, n, 1, KIND.OTHER);
  const thin = (k) => Math.max(k * u, 0.0004 * d);
  const hull = [0.74, 0.74, 0.7], dark = [0.16, 0.17, 0.2];     // a pale hull: the night tint leaves it just lighter than the sky
  const q = quatXTo(fx, 0, fz);
  const E = (p, sx, sy, sz, col) => body_(p[0], p[1], p[2], sx * u, sy * u, sz * u, col[0], col[1], col[2], 1, q[0], q[1], q[2], q[3], KIND.OTHER);
  E(P(1.4, 0, 0), 1.9, 1.0, 1.0, hull);                            // cabin
  E(P(3.0, 0, -0.25), 0.9, 0.7, 0.8, dark);                        // the glazed nose
  E(P(0.6, 0, 1.05), 1.5, 0.5, 0.7, hull);                         // engine cowling
  S(P(-0.4, 0, 0.45), P(-7.4, 0, 0.9), thin(0.26), hull, 3);       // tail boom
  S(P(-7.1, 0, 0.6), P(-7.9, 0, 2.7), thin(0.24), hull, 1);        // fin
  S(P(-8.5, -0.35, 1.3), P(-7.3, -0.35, 2.7), thin(0.07), dark, 1);  // tail rotor
  S(P(-8.5, -0.35, 2.7), P(-7.3, -0.35, 1.3), thin(0.07), dark, 1);
  S(P(1.0, 0, 1.4), P(1.0, 0, 2.3), thin(0.2), dark, 1);           // mast
  for (const a of [0.5, 0.5 + Math.PI / 2]) {
    const bx = Math.cos(a) * 5.6, bs = Math.sin(a) * 5.6;
    S(P(1.0 - bx, -bs, 2.35), P(1.0 + bx, bs, 2.35), thin(0.09), dark, 4);
  }
  for (const s of [-1, 1]) {
    S(P(-0.6, s * 1.15, -1.75), P(3.2, s * 1.15, -1.75), thin(0.09), dark, 2);   // skid
    for (const f of [0.2, 2.4]) S(P(f, s * 0.7, -0.9), P(f, s * 1.15, -1.75), thin(0.07), dark, 1);
  }
  const rn = Math.max(0.3 * u, 0.0013 * d);
  glowAt(out, P(1.6, -1.45, 0.1), NAV_RED, rn, 0.2, 4);            // port; the hull hides whichever is on the far side
  glowAt(out, P(1.6, 1.45, 0.1), NAV_GREEN, rn, 0.2, 4);
  glowAt(out, P(-8.0, 0, 1.0), NAV_WHITE, rn * 0.9, 0.18, 4);
  glowAt(out, P(-1.2, 0, -1.25), NAV_RED, rn * 0.8, 0.18, 3);
  // the searchlight, and its cone down to the roofs ahead of it (by night)
  const lampP = P(2.5, 0, -1.4);
  const L = out.L || lightState(ctx, out);
  glowAt(out, lampP, BEAM, Math.max(0.4 * u, 0.0019 * d), L.night > 0.3 ? 0.3 : 0.12, 5);
  if (L.night > 0.3) {
    const hr = makeRng(c.id), roof = groundY(ctx, x, d) + 18 + 14 * hr();
    const H = lampP[1] - roof, lean = 0.3 + 0.35 * hr();
    const foot = [lampP[0] + c.dir * H * lean, roof, lampP[2] + H * 0.12];
    const len2 = Math.hypot(H * lean, H), R1 = 0.085 * len2;
    beam(out, lampP, foot, 0.4 * u, R1, 0.26, 0.07, BEAM, 6);
    light(out, foot[0], roof + 0.5, -foot[2], R1 * 1.9, R1 * 0.22, R1 * 1.5, BEAM, 0.3);      // where it lands
    light(out, foot[0], roof + 0.5, -foot[2], R1 * 0.8, R1 * 0.12, R1 * 0.7, BEAM, 0.45);
  }
}

// An airship broadside on: a silver envelope lit from inside, tail fins, a gondola with lit
// windows, and on its flank a lit sign of two lines.
// c: { x (world), y, d, dir, len, wrong (level 1: 1, 2 = a copy gone wrong) }
function blimp(ctx, out, c) {
  const d = c.d, x = c.x - ctx.x0, y = c.y, z = -d, Lb = c.len, R = Lb * 0.15, dir = c.dir;
  if (x < -Lb || x > ctx.length + Lb) return;
  const r = makeRng(c.id), wrong = c.wrong || 0, up = wrong === 2 ? -1 : 1;   // the third copy hangs upside down
  const night = (out.L || lightState(ctx, out)).night > 0.3;
  const kind = c.surreal ? KIND.SURREAL : KIND.OTHER;
  const P = (f, s, v) => [x + dir * f * Lb, y + up * v * R, z + s * R];      // f along (nose +0.5), s towards the line, v up, in radii
  const silver = [0.62, 0.64, 0.69], shadow = [0.36, 0.38, 0.43], body_ = stillOut(out);
  const n = 8, prof = (t) => Math.sin(Math.PI * Math.pow(t, 0.8));            // fullest two fifths back from the nose
  const sign = NEON[(Math.floor(r() * NEON.length) + wrong * 2) % NEON.length], sign2 = r() < 0.5 ? [1.0, 0.95, 0.85] : NEON[(Math.floor(r() * NEON.length) + wrong) % NEON.length];
  const pale = mix3(sign, [1, 1, 1], 0.72), pm = Math.max(pale[0], pale[1], pale[2]), wash = [pale[0] / pm, pale[1] / pm, pale[2] / pm];   // brightest channel at 1: a light
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, rr = R * prof(t), f = 0.5 - t;
    body_(x + dir * f * Lb, y, z, Lb / n * 0.78, rr * 0.78, rr * 0.78, silver[0], silver[1], silver[2], 1, 0, 0, 0, 1, kind);
    // lit from inside by night, as a show airship is: brightest amidships
    if (night) light(out, x + dir * f * Lb, y - up * rr * 0.05, d - rr * 0.4, Lb / n * 0.74, rr * 0.64, rr * 0.3, wash, i >= 1 && i <= 5 ? 0.3 : 0.18);
  }
  // fins: top, bottom and one each side
  for (const [s, v] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    const a = P(-0.36, s * 0.25, v * 0.25), b = P(-0.49, s * 1.2, v * 1.2);
    strut(body_, a[0], a[1], a[2], b[0], b[1], b[2], Math.max(R * 0.14, 0.0005 * d), shadow, 2, 1, kind);
  }
  // gondola and its windows
  const g = P(0.06, 0, -1.1);
  body_(g[0], g[1], g[2], Lb * 0.075, R * 0.17, R * 0.2, 0.2, 0.2, 0.23, 1, 0, 0, 0, 1, kind);
  const wa = P(0.0, 0.22, -1.08), wb = P(0.125, 0.22, -1.08);
  strut(out, wa[0], wa[1], wa[2], wb[0], wb[1], wb[2], Math.max(R * 0.05, 0.0007 * d), CABIN, 4, 0.9, KIND.LIGHT);
  // the sign: two lines of lit letters lying on the curve of the flank
  const rows = [[0.36, sign, 11], [-0.2, sign2, 9]];
  for (let j = 0; j < rows.length; j++) {
    const [v, col, m] = rows[j];
    const s = Math.sqrt(1 - v * v) * 0.93, a = -0.19 + 0.03 * j, w = 0.4 - 0.06 * j, hh = R * 0.2;
    for (let i = 0; i < m; i++) {
      if (((hashInts(c.id, 7, j, i) & 7) < 1 + wrong * 2) && i > 0 && i < m - 1) continue;      // gaps between words (more of them on a wrong copy)
      const p = P(a + (i + 0.5) * w / m, s, v);
      light(out, p[0], p[1], -p[2], Lb * w / m * 0.36, hh, R * 0.04, col, 0.95);
    }
  }
  // white at the nose, red on the top fin and under the gondola
  const rn = Math.max(R * 0.05, 0.0013 * d);
  glowAt(out, P(0.51, 0, 0), NAV_WHITE, rn, 0.2, 4);
  glowAt(out, P(-0.5, 0, 1.3), NAV_RED, rn, 0.2, 4);
  glowAt(out, P(0.06, 0, -1.4), NAV_RED, rn * 0.8, 0.18, 3);
}

// Searchlights from a downtown roof: a fan of narrow beams leaning different ways and tilted in
// depth, so that they close and open like scissors as the train goes by (they cannot sweep). Each
// runs up to about four fifths of the way to the top of the window and fades out. By night only.
// c: { x (world), d, n, id }
function searchlights(ctx, out, c) {
  const L = out.L || lightState(ctx, out);
  if (L.night < 0.5) return;
  const r = makeRng(c.id), d0 = c.d, x = c.x - ctx.x0, y0 = groundY(ctx, x, d0) + 90 + 60 * r();
  const r0 = Math.max(8, 0.002 * d0);
  for (let b = 0; b < c.n; b++) {
    const lx = (b - (c.n - 1) / 2) * 0.34 + (r() - 0.5) * 0.3, lz = (r() - 0.5) * 0.7, top = 0.3 + 0.1 * r();
    const vl = Math.hypot(lx, 1, lz), vx = lx / vl, vy = 1 / vl, vz = lz / vl;
    const len = (EYE + top * d0 - y0) / (vy + top * vz);      // reaches the height `top` in the frame
    const bx = x + (b - (c.n - 1) / 2) * 18;
    beam(out, [bx, y0, -d0], [bx + vx * len, y0 + vy * len, -d0 + vz * len], r0, r0 * 3.2, 0.3, 0.015, BEAM, 8);
    glowPoint(out, bx, y0, d0, BEAM, r0 * 1.5, 0.2, 4);
  }
}

// ---------------------------------------------------------------------------------------------
// Level 1
// ---------------------------------------------------------------------------------------------

// Logic: on one building in three (by its world id), window lights form a slow diagonal band
// across the facade instead of the hour-based random scatter. Returns a pattern(gx, gy, nx, ny) for cityBlock / farTower, or null.
function windowPattern(ctx, logic) {
  if (logic <= 0) return null;
  const ws = worldSeed(ctx);
  return (gx, gy, nx, ny) => {
    // a diagonal band of light sweeping across each facade; the band width follows logic
    const v = Math.sin((gx / Math.max(1, nx)) * Math.PI * 2 + (gy / Math.max(1, ny)) * Math.PI * 3);
    return v > 1 - 1.4 * logic;
  };
}

// Logic: the same corner shop and sign repeating along the first street every 72 m, each copy
// a little more wrong (the sign's colour drifting, letters dropping out, the building leaning taller).
function repeatingStretch(ctx, wx, logic) {      // wx: WORLD x, so both callers and every chunk agree
  return noise1(wx / 3000, worldSeed(ctx) + 123) < 0.3 + logic;
}
function* repeatingShop(ctx, out, L, logic) {
  if (logic <= 0) return;
  const P = 72;
  const q = L.rows[0], qn = L.rows[1];
  for (const { i, wx0 } of cellsAround(ctx, P, 40)) {
    if (!repeatingStretch(ctx, wx0 + P / 2, logic)) continue;
    const wrong = (((i % 7) + 7) % 7) / 6;
    const d = q.D + q.w / 2 + 3 + 7;
    const hue = NEON[0], to = NEON[1];
    const c = [1.0, lerp(hue[1], to[1], wrong) * 0.7, lerp(hue[2], to[2], wrong)];
    const id = hashInts(worldSeed(ctx), 999);     // the same design every time
    yield* cityBlock(ctx, out, wx0 + P / 2 - ctx.x0, d, {
      w: 18, dep: 14, h: 12.4 + 3.1 * Math.round(wrong * 3 * logic * 3), id, wall: BRICK[2], k: 1,
      shop: { color: c, gaps: (s, n) => ((s * 7 + i * 3) % 11) / 11 < wrong * 0.4, window: [1.0, 0.9, 0.74] },
    });
    // the same parked car outside, every time
    yield* car(ctx, out, wx0 + P / 2 - 4 - ctx.x0, q.D + q.w / 2 - 1.1, CAR[2], 1, 0);
  }
}

// Topology: blocks of city broken off and floating over the mid band, lit windows and all.
function* floatingBlocks(ctx, out, L, topo) {
  for (const { i, wx0 } of cellsAround(ctx, 900, 200)) {
    const r = worldRng(ctx, 901, i);
    if (r() > 0.75 * topo) continue;
    const d = 700 + r() * 1800, x = wx0 + r() * 900 - ctx.x0;
    const y = groundY(ctx, x, d) + 90 + 220 * r() * topo;
    const R = 40 + 40 * r();
    // the broken underside: earth, pipes and concrete tapering down
    yield* blob(ctx, out, x, y - R * 0.35, d, R, R * 0.45, R * 0.6, { n: Math.round(160 * Math.sqrt(out.density)) + 20, color: [0.3, 0.27, 0.24], rng: r, kind: KIND.SURREAL, inner: 0.3, amb: 0.55 });
    const nb = 2 + Math.floor(r() * 4);
    for (let b = 0; b < nb; b++) {
      const bx = x + (r() - 0.5) * R * 1.2, bw = 14 + 14 * r(), bh = (4 + 10 * r()) * 3.2;
      yield* cityBlock(ctx, out, bx, d - R * 0.2, { w: bw, dep: 14, h: bh, id: hashInts(worldSeed(ctx), 903, i, b), y, wall: CONCRETE[b % CONCRETE.length], k: 1, minS: 0.4, kind: KIND.SURREAL, dark: false });
    }
    if (out.L.lamps) light(out, x, y - R * 0.5, d - R * 0.5, R * 0.8, R * 0.3, 2, [1.0, 0.62, 0.3], 0.05);
  }
}

// Scale: towers of impossible height on the skyline, thinning out into the sky as they rise.
function* impossibleTowers(ctx, out, scale, pattern) {
  for (const { i, wx0 } of cellsAround(ctx, 6000, 400)) {
    const r = worldRng(ctx, 911, i);
    if (r() > 0.75 * scale) continue;
    const d = 4500 + r() * 4500, x = wx0 + r() * 6000 - ctx.x0;
    const h = (2500 + 4000 * r()) * scale;
    yield* farTower(ctx, out, x, d, 110 + 110 * r(), h, hashInts(worldSeed(ctx), 911, i), { kind: KIND.SURREAL, fade: true, pattern, litK: 0.5 });
  }
}

// Topology: a second city hanging upside down from the sky, its towers pointing at ours.
function* hangingCity(ctx, out, topo) {
  const ws = worldSeed(ctx);
  for (const { i, wx0 } of cellsAround(ctx, 14000, 3000)) {
    const r = worldRng(ctx, 921, i);
    if (r() > 0.9 * topo) continue;
    const cx = wx0 + r() * 14000, cd = 7000 + r() * 4000, R = 3000 + 2500 * r();
    const ceil = 2600 + 800 * r();       // the hanging city's ground, high above ours
    const n = 30 + Math.floor(50 * r());
    for (let t = 0; t < n; t++) {
      const a = r.gauss() * 0.5, d = clamp(cd + r.gauss() * 0.3 * R, 3500, 13500);
      const x = cx + a * R - ctx.x0;
      const h = (80 + 400 * r() * Math.exp(-a * a * 2)) * (0.6 + 0.4 * topo);
      const w = 40 + 60 * r();
      const id = hashInts(ws, 923, i, t);
      const tr = makeRng(id);
      const s = Math.max(5, 0.0045 * d / Math.sqrt(Math.min(1, out.density)));
      // its top hangs downward: a parapet band closes the tip, the body stops above it (the last
      // row level and flattened) and the lights stop short of it, as on the towers below
      const ny = Math.max(2, Math.round(h / (s * 1.05))), ny0 = Math.max(1, Math.round(h / (s * 1.5)));   // ny0: the old row count, which set how many lights
      const T = Math.min(0.3 * h, Math.max(0.5 * h / ny, 2 * d / 1158)), hb = h - T;
      const col = shade(CONCRETE[t % CONCRETE.length], 0, -1, 0.5, 0.5, 0.3), cc = mul3(col, 0.6);
      for (let k = 0; k < 3; k++) out(x, ceil - hb - (k + 0.5) * T / 3, -(d - 0.5), w * 0.5, T / 3 * 0.72, s * 0.3, cc[0], cc[1], cc[2], 1, 0, 0, 0, 1, KIND.SURREAL);
      for (let j = 0; j < ny; j++) {
        const tip = j === ny - 1;
        const yy = ceil - (j + 0.5) / ny * hb;
        out(x, yy, -d, w * 0.5, hb / ny * (tip ? 0.4 : 0.7), s * 0.3, col[0], col[1], col[2], 0.9, 0, 0, 0, 1, KIND.SURREAL);
        if (tr() < (out.L.lit * 0.8 + 0.1 * out.L.night) * ny0 / ny && !tip) light(out, x + (tr() - 0.5) * w * 0.7, yy, d - 2, s * 0.35, Math.min(s * 0.3, hb / ny * 0.3), 1, winColor(tr()), 0.85);
        if (out.due()) yield;
      }
      if (out.L.night > 0.1 && tr() < 0.25) glowPoint(out, x, ceil - h - 4, d - 3, RED, Math.max(3, 0.0025 * d), 0.15, 3);
    }
    // the underside of its ground: a faint dark ceiling with a scatter of street lights
    const m = Math.round(110 * Math.sqrt(out.density));
    for (let t = 0; t < m; t++) {
      const x = cx + (r() - 0.5) * 2.4 * R - ctx.x0, d = clamp(cd + (r() - 0.5) * 1.2 * R, 3500, 13500);
      if (out.L.lamps) light(out, x, ceil + 5, d, 0.0025 * d, 0.0012 * d, 0.0025 * d, r() < 0.6 ? SODIUM : winColor(r()), 0.5);
      else out(x, ceil + 10, -d, 0.012 * d, 0.003 * d, 0.012 * d, 0.3, 0.3, 0.32, 0.8, 0, 0, 0, 1, KIND.SURREAL);
      if (out.due()) yield;
    }
  }
}

export const nightcityBiome = {
  name: 'nightcity',
  palette: PAL,
  // Flat: the city reads through what rises. The line runs on a 6 m viaduct-embankment, so the eye is
  // above the street: it sees the lamp pools, and over the terrace roofs to the city behind.
  terrain: { cutting: CUTTING, roll: 2, rollScale: 500, rise: 0.012, hills: 25, hillScale: 2500, mountains: 250, mountainScale: 9000, mountainStart: 6000 },
  hazeDist: 6500,
  hours: [20, 2],
  // The beat (see withMove): every light on the kick, and the mid band turning their hue. No kind
  // swells in unison: what answers in turns is tagged (trees and cranes, grove()).
  lightsOnKick: true,
  lightDeep: 1,   // and by blocks, hard: some of the windows flare on each kick, others on the next
  midHue: 0.6,
  beatKinds: [],
  generators: { trackside, near, mid, far },
};

// For scripts that look things up: pass { terrain } for a world (see scripts/pass-strip.mjs).
export const _debug = {
  layout, rowAt, crossX, crossIn, crossW, riverAt, riverNear, district, downtown,
  // everything in the sky whose world x lies in [a, b): { type, x, y, d, ... } (see skyTraffic)
  sky: (ctx, a, b, dials) => skyTraffic(ctx, a, b, dials || ctx.dials),
  // tower cranes whose world x lies in [a, b): { x, d, H }
  cranes(ctx, a, b) {
    const res = [];
    for (let i = Math.floor(a / 420); i < b / 420; i++) {
      const r = worldRng(ctx, 711, i);
      if (r() > 0.4) continue;
      const d = 400 + r() * 2200;
      res.push({ x: i * 420 + r() * 420, d, H: 45 + 35 * r() });
    }
    return res;
  },
  // the near band's blocks: { k, j, type, xa, xb, da, db }
  blocks(ctx, a, b) {
    const L = layout(ctx), res = [];
    for (let k = 0; k + 1 < L.rows.length && L.rows[k].D < 300; k++) {
      for (let j = Math.floor(a / CW); j < b / CW; j++) {
        const q = L.rows[k], qn = L.rows[k + 1];
        const r = worldRng(ctx, 601, k, j), u = r();
        const da = q.D + q.w / 2 + 3, db = qn.D - qn.w / 2 - 3;
        const xm = (crossX(L, j) + crossX(L, j + 1)) / 2, rn = riverNear(L, xm);
        if (rn < da + 12) continue;
        const type = rn < RIVER_FAR && (Math.min(db, rn - 5) - da < 24 || rn - Math.min(db, rn - 5) < 60) ? 'quay' : blockType(district(L, xm), u, da);
        res.push({ k, j, type, xa: crossX(L, j), xb: crossX(L, j + 1), da, db: Math.min(db, rn - 5) });
      }
    }
    return res;
  },
};
