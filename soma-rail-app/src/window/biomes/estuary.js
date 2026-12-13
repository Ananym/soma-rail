// "Estuary": an industrial estuary at blue hour, seen from a low embankment across the marsh.
//
// Wide, low and wet. The line runs on a bank a couple of metres above saltmarsh cut by winding
// creeks and pools; beyond the marsh, glistening mud flats with runnels and standing water run out
// to the estuary channel, which carries ships under way and blinking channel buoys. Industry stands
// well back, along the far bank and on the horizon, in set pieces with long empty gaps of marsh and
// water between them, so that one or two are in view at once: a refinery (pipe racks, columns and
// spheres under hundreds of small work lamps, flare stacks with a real flame and its glow on the
// smoke above), cooling towers with big plumes leaning downwind and lit from below, a container
// port (ship-to-shore cranes with booms up or down, red aircraft lights, boom lights, coloured
// stacks under floodlights, a ship alongside), gasometers (lattice guide frames), a power station
// with tall chimneys and stacked red lights, a jetty with a tanker. Pylons march across the marsh
// with their wires; a lonely pub or a short terrace stands by a level crossing; a wrecked hulk lies
// on the mud; waders and geese pick over the flats in the last light. A road of sodium lamps runs
// along the far bank in stretches. Far off: a low dark shore, a strip of hills and a sodium murk
// over the towns on the horizon.
//
// The industry is in three ranks. In front, in stretches along the line (about one 1250 m cell in
// two), works stand on made ground on the marsh 60 to 290 m out (nearWorks): a low pipe rack at
// their front with steam vents on it, and behind it a row of units with marsh between some of them,
// assembled from the plant pieces (tank farms in their bunds with stairs spiralling up the tanks,
// process columns with platforms and ladders, banded chimneys, sawtooth sheds, silos with their
// conveyor gallery, a substation, one flare). Behind those on the far bank the set pieces, now
// fuller (a second rank of columns, a tank farm and banded chimneys at the refinery, gantries in the
// container yard, a substation by the power station, a tank farm and sheds at the gasworks), and in
// most of the gaps between set pieces a smaller works from the same plant pieces (infill), set in
// the gap's middle so that water and marsh still open out between works.
//
// It must not read as a second night city: no street grid, no towers of lit windows, no neon. Most
// of any frame is sky, water and mud; the industry is a low frieze with a few tall things.
//
// LIGHT. Blue hour (hours / holdHours below): the sky deep blue with a band of afterglow, the land
// tinted to a third of its colour or less, so unlit things are near-black silhouettes. Everything
// that must be seen is a light (a channel >= 0.97, KIND.LIGHT, which ignores the tint) or a surface
// painted lit by hand with faint light splats (the foot of a cooling tower, a floodlit container
// stack, a plume over a flare). Rim light from the afterglow (low on the right, +x, where the sun
// went down) is a paler natural tone on the +x limb of round things.
//
// REFLECTIONS are the signature. Everything that stands over the water and the wet (structures,
// ships, buoys, lamps, flames, the hulk, the birds) is drawn a second time mirrored in the water
// plane by mirrorOut: the same x and distance, y' = LV - (y - LV), so the image is right from every
// point of a pass. A lamp's image is a crisp point and a smeared vertical streak below it (ripples),
// tagged with the lamp's own motion class, so a chasing lamp's reflection chases with it. The water
// and the wet mud are veils (low opacity) over that mirror world, so the image shows through them;
// the dry mud, creek banks and the marsh are opaque, so they break it, as banks do. What shows
// through the veils where nothing is reflected is the engine's underlay: a blue-grey that the tint
// takes down to the deep blue of the reflected sky (and the haze colour at the horizon: the
// afterglow), which also passes for wet mud in the dark.
//
// THE BEAT. Lights answer the kick (lightsOnKick). The things that pulse in shape, all from the
// shader's existing motion classes:
//   flares   a flame of eight tongues (skirt, lobes, middle, tall tip, a lick downwind, side
//            tongues), each a pair of opaque light splats in its own chorus group, so on each beat
//            a different three or four tongues swell and the flame changes outline: fat and low,
//            leaning, tall and thin. Drawn by day too.
//   plumes   from the mouth of a cooling tower or chimney, a train of eight puffs answering the
//            beat (towers: grove groups, on the kick; chimneys: chorus groups, on the hats), the
//            groups counted down the train (climb) so the swelling run steps up the plume beat by
//            beat; above it the billowing VAPOUR body.
//   vents    steam puffs on short stacks along the pipe racks, a chorus group per vent counted
//            along x: a run of three or four neighbouring vents puffs, and the run moves on.
//   red      warning lights (warnLight: chimneys, tall columns, tower rims, crane tops, gasholders)
//            are chorus lights, counted down a chimney so the blink climbs it, and along a quay by
//            world x so it runs from crane to crane.
// Rows of lamps strung along x (perimeter roads, the quay, the jetty head, the far-bank road, the
// pipe racks, conveyor galleries, crane booms seen one crane after the next) are MOVE.CHASE, a
// wave running along the line. Plume bodies and flare smoke MOVE.VAPOUR. Buoys and the other
// lamps are plain lights (they swell on the kick). Reeds and marsh grass MOVE.SWAY,
// patches of sea lavender in flower chorus groups (eight, by world cell: a few answer each beat),
// scrub and the few trees grove groups (a pair two apart per kind, neighbours alternating by world
// hash), birds on the mud MOVE.FLASH, skeins of geese on the wing (kit flight, FLIGHT.STEADY), the
// pub's sign swinging (MOVE.FLAG), ships and rigid machines MOVE.STILL. The land and the structures' steel
// never swell (beatKinds is empty).
//
// Layout: one pure function of the world seed (world(ctx)): the marsh edge, the channel's near and
// far edges are smooth functions of world x; set pieces, ships, buoys, pylon lines, the crossing
// and the hulk sit in world cells drawn from world hashes, so a thing cut by a chunk or band border
// is drawn identically on both sides. A set piece is drawn by the band its anchor distance falls in,
// with a wide band margin, so it is never cut at a band border. Only the ground fill uses ctx.rng.
// Budget: the mid and far bands draw their cheap things first and the works last under an
// allowance (66% and 60% of the count), the rest for the ground fill; surfaces coarsen with the
// budget (fineK), and past 2 to 4 km stairs, rails, platforms and rack bents are left out.
//
// Surreal dials (all 0 at level 0):
//   scale     cooling towers and chimneys of impossible height, their plumes joining the clouds
//   topology  a coaster sailing through the air above the marsh with its lights on; a quay crane
//             walking out across the mud flats on its splayed legs
//   logic     flares burning in other colours (green, violet, ice blue); buoys in a row that blink
//             in colours no chart allows
import { hashInts, hashString, makeRng, noise1, noise2 } from '../rng.js';
import { makeTerrain } from '../terrain.js';
import {
  KIND, MOVE, makeOut, worldSeed, worldRng, worldHash, cellsAround, groundY, detail, shade, jitter,
  mul3, mix3, smooth, clamp, lerp, strut, quatXTo, quatYaw, quatRoll, overheadLine, fence, house, grove,
  swayBlob, swayStrut, chorus, flightCell, flyBody, flyWing, FLIGHT, FLY_CELL, Q_ID,
} from './kit.js';

const PAL = {
  ground: [0.2, 0.2, 0.22],
  // what the engine draws below the horizon behind the splats: seen through the water's veil it is
  // the reflected sky (the tint takes it to a deep blue), elsewhere it passes for wet mud
  underlay: [0.34, 0.4, 0.54],
  foliage: [0.18, 0.2, 0.13],
  scrub: [0.16, 0.18, 0.12],
};

// Terrain: dead flat. The ground the kit sees (trackside furniture) is the marsh top, CUT below
// rail level beyond the embankment; everything else takes its height from surface() below.
const CUT = 2.0;
const TERRAIN = { cutting: CUT, roll: 0, rise: 0, hills: 0, mountains: 0 };
const LV = -2.45;          // water level (the marsh top stands 0.45 m above it)
const MARSH_Y = -CUT;
const STILL = MOVE.STILL;

// ---------------------------------------------------------------------------------------------
// Colours. Natural surfaces stay <= 0.8; lights pin a channel at 1.0.
// ---------------------------------------------------------------------------------------------
const C = {
  ballast: [0.34, 0.32, 0.3],
  bank: [0.24, 0.27, 0.19],          // the embankment's rough grass
  marsh: [0.27, 0.3, 0.21],          // sea purslane and cord grass, grey-green
  marshStraw: [0.4, 0.36, 0.24],
  mud: [0.31, 0.28, 0.25],
  mudBank: [0.36, 0.32, 0.29],       // the sheer mud wall of a creek, catching the sky
  wet: [0.24, 0.21, 0.19],
  gloss: [0.62, 0.64, 0.74],         // a wet sheen catching the afterglow
  water: [0.34, 0.4, 0.52],          // the veil of the water: a little sky
  farLand: [0.14, 0.14, 0.14],
  steel: [0.13, 0.13, 0.14],
  steelRim: [0.42, 0.42, 0.5],
  concrete: [0.3, 0.3, 0.31],
  concreteRim: [0.6, 0.58, 0.62],
  tankPale: [0.46, 0.46, 0.47],
  brick: [0.22, 0.15, 0.12],
  hull: [0.1, 0.1, 0.11],
  hullRed: [0.32, 0.08, 0.06],
  superW: [0.55, 0.55, 0.56],
  plume: [0.74, 0.75, 0.8],
  smoke: [0.2, 0.19, 0.19],
  wood: [0.16, 0.12, 0.09],
  reed: [0.46, 0.4, 0.27],
  reedHead: [0.36, 0.29, 0.2],
  grassTuft: [0.5, 0.46, 0.32],      // cord grass gone to straw: pale against the purslane
  bandRed: [0.52, 0.11, 0.08],       // a chimney's warning bands
  bandWhite: [0.72, 0.72, 0.7],
  tankGreen: [0.25, 0.31, 0.25],
  insul: [0.56, 0.57, 0.6],          // aluminium cladding on lagged pipes and columns
  rust: [0.32, 0.19, 0.12],
  shed: [0.3, 0.32, 0.34],           // profiled steel sheeting
  shedRoof: [0.2, 0.21, 0.23],
  bund: [0.22, 0.23, 0.18],          // the grassed earth wall round a tank farm
  steam: [0.78, 0.78, 0.8],
  silo: [0.5, 0.5, 0.48],
};
const SODIUM = [1.0, 0.6, 0.24];
const SODIUM2 = [1.0, 0.7, 0.36];
const WHITE = [0.9, 0.95, 1.0];
const WARMW = [1.0, 0.86, 0.66];
const RED = [1.0, 0.08, 0.05];
const GREEN = [0.2, 1.0, 0.45];
const FLAME = [1.0, 0.55, 0.16];
const FLAMEC = [1.0, 0.9, 0.62];
const WINDOW = [1.0, 0.74, 0.42];
const LIT_PAINT = [1.0, 0.66, 0.38];      // a surface under sodium light, painted by hand
const BOX = [[0.62, 0.12, 0.08], [0.1, 0.24, 0.5], [0.56, 0.5, 0.42], [0.14, 0.38, 0.2], [0.6, 0.36, 0.08], [0.5, 0.5, 0.52], [0.36, 0.1, 0.24], [0.08, 0.36, 0.42]];
// (the same, lit: their brightest channel at 1, laid over the dark face at low opacity)
const BOXLIT = BOX.map((c) => { const m = Math.max(c[0], c[1], c[2]); return [c[0] / m, c[1] / m, c[2] / m]; });
// sea lavender and sea aster: violet and mauve heads over the marsh (natural colours)
const LAVENDER = [[0.42, 0.37, 0.48], [0.48, 0.41, 0.52], [0.39, 0.35, 0.44], [0.52, 0.46, 0.55]];
const SURREAL_FLAME = [[0.3, 1.0, 0.45], [0.75, 0.35, 1.0], [0.55, 0.85, 1.0], [1.0, 0.3, 0.75]];

// ---------------------------------------------------------------------------------------------
// Time of day: the lights are part of the scenery (holdHours keeps the clock at blue hour); with a
// slot forced to day they go out and the scene is drawn plain.
// ---------------------------------------------------------------------------------------------
function lightState(ctx) {
  const h = ctx.hour != null ? (((ctx.hour % 24) + 24) % 24) : 20.6;
  const night = h >= 12 ? smooth(18.8, 19.9, h) : 1 - smooth(5.6, 6.6, h);
  // how much afterglow is left: full at the start of blue hour, gone by full night
  const glow = h >= 12 ? 1 - smooth(20.6, 22, h) : smooth(4.2, 5.8, h);
  return { on: night > 0.35, night, glow };
}

// ---------------------------------------------------------------------------------------------
// The world: edges of marsh and channel along world x, and the cells of everything placed.
// ---------------------------------------------------------------------------------------------
// The mouth: 0 where the far shore is near, 1 where the estuary opens to the sea.
const MOUTH = 6000;
function mouthAt(ws, wx) {
  const c = Math.floor(wx / MOUTH), h = hashInts(ws, 14, c) >>> 0;
  if ((h & 255) > 112) return 0;
  const mid = (c + 0.3 + 0.4 * ((h >>> 8) & 255) / 255) * MOUTH, half = 600 + 500 * ((h >>> 16) & 255) / 255;
  return 1 - smooth(half - 380, half, Math.abs(wx - mid));
}
const worlds = new Map();
function world(ctx) {
  const ws = worldSeed(ctx);
  let W = worlds.get(ws);
  if (W) return W;
  W = {
    ws,
    // the marsh's seaward edge (the mud flats begin), 35..250 m out: often the mud comes close
    marsh: (wx) => 32 + 220 * Math.pow(noise1(wx / 1150, ws + 11), 2),
    // the channel's near edge, beyond the flats
    chN: (wx) => 32 + 220 * Math.pow(noise1(wx / 1150, ws + 11), 2) + 170 + 480 * noise1(wx / 2700, ws + 12),
    // the channel's width: 0.45..1.2 km, and in wide stretches (the mouth) the far shore far off.
    // A mouth is 1.2 to 2.2 km of line, in under half of the MOUTH cells (it was a slow noise at
    // 9 km: mouths of 3 to 17 km, a whole song or three of open water with the works as specks
    // beyond it).
    chW: (wx) => 450 + 750 * noise1(wx / 3300, ws + 13) + 6500 * mouthAt(ws, wx),
    wind: (ws & 1) ? 1 : -1,       // the way the plumes lean (along x)
    pieces: new Map(),
  };
  W.chF = (wx) => W.chN(wx) + W.chW(wx);
  worlds.set(ws, W);
  if (worlds.size > 6) worlds.delete(worlds.keys().next().value);
  return W;
}

// What the ground is at (wx, d): sets S.t (the type) and S.y (its height). Cheap: a few noise calls.
const T = { MARSH: 0, CREEK: 1, POOL: 2, MUD: 3, WET: 4, RUNNEL: 5, CHAN: 6, BANKMUD: 7, FAR: 8, LAGOON: 9 };
const S = { t: 0, y: 0, k: 0 };
function surface(W, wx, d) {
  const ws = W.ws;
  const me = W.marsh(wx) + 34 * (noise2(wx / 46, d / 38, ws + 21) - 0.5);
  if (d < me) {
    // creeks: winding iso-lines of a noise, wider further out so they stay visible; a sheer mud
    // bank either side
    // (two systems: big creeks winding out to the flats, and small ones branching between them)
    const cw = 0.026 + d * 0.00009;
    const cv = Math.abs(noise2(wx / 150, d / 210, ws + 22) - 0.5) / cw;
    const cv2 = Math.abs(noise2(wx / 70, d / 85, ws + 29) - 0.5) / (cw * 0.6);
    const c = Math.min(cv, cv2);
    if (c < 1) { S.t = T.CREEK; S.y = LV; S.k = c; return S; }
    if (c < 1.45) { S.t = T.BANKMUD; S.y = LV + 0.25; S.k = 0; return S; }
    const pv = noise2(wx / 38, d / 34, ws + 23);
    if (pv > 0.68 && d > 14) { S.t = pv > 0.72 ? T.POOL : T.BANKMUD; S.y = pv > 0.72 ? LV + 0.1 : LV + 0.3; S.k = 0; return S; }
    S.t = T.MARSH; S.y = MARSH_Y; S.k = noise2(wx / 22, d / 19, ws + 24); return S;
  }
  const cn = W.chN(wx);
  if (d < cn) {
    // the flats: runnels draining toward the channel (iso-lines stretched across the line), pools
    // of standing water, wet and drier mud; a glistening slope down to the channel
    if (d > cn - 45) { S.t = T.WET; S.y = LV + 0.04; S.k = (cn - d) / 45; return S; }
    const rv = Math.abs(noise2(wx / 70, d / 320, ws + 25) - 0.5);
    if (rv < 0.026 + d * 0.00003) { S.t = T.RUNNEL; S.y = LV + 0.01; S.k = 0; return S; }
    // (most of the flats are wet and shine, a mirror broken by low ridges of drier mud)
    const m = noise2(wx / 130, d / 95, ws + 26) * 0.7 + noise2(wx / 31, d / 27, ws + 27) * 0.3;
    if (m < 0.34) { S.t = T.RUNNEL; S.y = LV + 0.01; S.k = 0; return S; }
    S.t = m < 0.62 ? T.WET : T.MUD; S.y = LV + (m < 0.62 ? 0.05 : 0.16); S.k = m; return S;
  }
  const cf = cn + W.chW(wx);
  if (d < cf) { S.t = T.CHAN; S.y = LV; S.k = 0; return S; }
  // the far bank: low dark land with lagoons
  if (d < cf + 30) { S.t = T.WET; S.y = LV + 0.1; S.k = 0.5; return S; }
  const lv = noise2(wx / 400, d / 300, ws + 28);
  if (lv > 0.78) { S.t = T.LAGOON; S.y = LV + 0.1; S.k = 0; return S; }
  S.t = T.FAR; S.y = LV + 0.9; S.k = lv; return S;
}
const isWater = (t) => t === T.CREEK || t === T.POOL || t === T.RUNNEL || t === T.CHAN || t === T.LAGOON;

// ---------------------------------------------------------------------------------------------
// Emitting: lights, and the mirror in the water
// ---------------------------------------------------------------------------------------------
function L(out, x, y, d, sx, sy, sz, c, o, mv = 0) {
  return out(x, y, -d, sx, sy, sz, c[0], c[1], c[2], o, 0, 0, 0, 1, KIND.LIGHT, mv);
}
// A glowing point with a soft halo; r should grow with distance so far lamps stay visible.
function glowPoint(out, x, y, d, c, r, halo = 0.16, mv = 0, hk = 4.5) {
  L(out, x, y, d, r, r, r, c, 1, mv);
  if (halo > 0) L(out, x, y, d + 0.1, r * hk, r * hk, r * 1.5, c, halo, mv);
}
// The radius of a lamp's core at distance d: about 2 px, whatever the budget.
const lampR = (d) => Math.max(0.1, 0.0009 * d);

// mirrorOut(out): every splat goes out as it is and again mirrored in the water plane (when it
// stands above the water): a natural splat darker, greyer and drawn out a little downward, STILL;
// a light as a crisp image plus a smeared vertical streak below it, both with the light's own
// motion class (a chasing lamp's image chases with it), both kept under the waterline.
const mirrors = new WeakMap();
function mirrorOut(out) {
  let m = mirrors.get(out);
  if (m) return m;
  m = (x, y, z, sx, sy, sz, r, g, b, o = 1, qx = 0, qy = 0, qz = 0, qw = 1, kind = KIND.OTHER, mv = 0) => {
    const kept = out(x, y, z, sx, sy, sz, r, g, b, o, qx, qy, qz, qw, kind, mv);
    const h = y - LV;
    if (!kept || h < 0.05) return kept;
    const yy = LV - h;
    if (kind === KIND.LIGHT) {
      // (a chorus splat is drawn opaque whatever its opacity, so a flame tongue's or a blinking
      // warning light's image would shine as bright as the thing: its image is a plain light)
      const mi = (mv & 15) === MOVE.CHORUS ? 0 : mv;
      out(x, yy, z, sx * 1.05, sy * 1.2, sz, r, g, b, o * 0.55, -qx, qy, -qz, qw, KIND.LIGHT, mi);
      if (o > 0.5) {
        const st = Math.min(h * 0.5, sy * 7);
        out(x, LV - h * 1.2, z, sx * 0.85, st, sz, r, g, b, 0.22, 0, 0, 0, 1, KIND.LIGHT, mi);
      }
    } else {
      const l = 0.3 * r + 0.55 * g + 0.15 * b, k = 0.72;
      out(x, yy - sy * 0.1, z, sx * 1.03, sy * 1.18, sz * 1.03, (r + (l - r) * 0.25) * k, (g + (l - g) * 0.25) * k, (b + (l - b) * 0.25) * k * 1.05, o, -qx, qy, -qz, qw, kind === KIND.SURREAL ? KIND.SURREAL : KIND.OTHER,
        mv === MOVE.VAPOUR ? MOVE.VAPOUR : STILL);
    }
    return kept;
  };
  m.due = out.due; m.left = () => out.left(); m.ctx = out.ctx; m.density = out.density; m.full = out.full; m.detailK = out.detailK;
  Object.defineProperty(m, 'n', { get: () => out.n });
  Object.defineProperty(m, 'limit', { get: () => out.limit, set: (v) => { out.limit = v; } });
  m.q = (x, y, z, sx, sy, sz, c, o, q, kind) => m(x, y, z, sx, sy, sz, c[0], c[1], c[2], o, q ? q[0] : 0, q ? q[1] : 0, q ? q[2] : 0, q ? q[3] : 1, kind);
  mirrors.set(out, m);
  return m;
}
// An out that tags every splat with one motion class (rigid things STILL, a tree's grove group).
const tagged = new WeakMap();
function withMove(out, move) {
  let byMove = tagged.get(out);
  if (!byMove) { byMove = new Map(); tagged.set(out, byMove); }
  let m = byMove.get(move);
  if (m) return m;
  m = (x, y, z, sx, sy, sz, r, g, b, o = 1, qx = 0, qy = 0, qz = 0, qw = 1, kind = KIND.OTHER, mv = 0) => out(x, y, z, sx, sy, sz, r, g, b, o, qx, qy, qz, qw, kind, mv || move);
  m.due = out.due; m.left = () => out.left(); m.ctx = out.ctx; m.density = out.density; m.full = out.full; m.detailK = out.detailK;
  Object.defineProperty(m, 'n', { get: () => out.n });
  Object.defineProperty(m, 'limit', { get: () => out.limit, set: (v) => { out.limit = v; } });
  m.q = (x, y, z, sx, sy, sz, c, o, q, kind) => m(x, y, z, sx, sy, sz, c[0], c[1], c[2], o, q ? q[0] : 0, q ? q[1] : 0, q ? q[2] : 0, q ? q[3] : 1, kind);
  byMove.set(move, m);
  return m;
}
const near = (ctx, x, half) => x + half > -10 && x - half < ctx.length + 10;
// The radius of structural steel at distance d (a line at any range).
const steelR = (out, d) => Math.max(0.06, 0.00055 * d / Math.sqrt(Math.min(1, out.density)));
// How finely surfaces are drawn: 1 at the default budget, falling with the budget below it. A band
// whose default count is over kit's NOMINAL (mid's is about 1.57 times it, far's 1.3) sets
// out.full to that ratio, so that halving the budget halves its works' splats; capping the plain
// density at 1 there left 300k drawing four fifths of 600k's works in half the count, and the
// allowance cut them off part drawn.
const fineK = (out) => Math.min(1, out.density / (out.full || 1));
// A surface splat size for shells at distance d.
const shellS = (out, d, k = 1) => Math.max(0.25, 0.0016 * d * k / Math.sqrt(fineK(out)));

// ---------------------------------------------------------------------------------------------
// The ground: a fill over a band from surface(), drawn as opaque discs (marsh, dry mud, banks) and
// veils (water, wet mud) over the mirror world, with glints of sheen on the wet.
// ---------------------------------------------------------------------------------------------
function* ground(ctx, out, W, Ls, opts) {
  const rng = ctx.rng;
  // (the glints and sheen below add about a tenth again: leave room for them)
  const n = Math.floor((opts.n != null ? opts.n : out.left()) / 1.1);
  if (n <= 0) return;
  const cap = ctx.count * 1.04;
  out.limit = Infinity;
  const dn = opts.dNear, df = opts.dFar, p = opts.power || 1.5, cover = opts.cover || 2.8;
  const a1 = 1 - p, A = Math.pow(dn, a1), B = Math.pow(df, a1), Z = (B - A) / a1;
  const Lx = ctx.length;
  const sheen = Ls.glow;
  for (let i = 0; i < n; i++) {
    const u = (i + rng()) / n;
    const d = Math.pow(A + u * (B - A), 1 / a1);
    const x = rng() * Lx, wx = ctx.x0 + x;
    const dens = (n * Math.pow(d, -p) / Z) / Lx;
    const r = clamp(Math.sqrt(cover / (Math.PI * dens)), 0.0015 * d, 0.06 * d);
    surface(W, wx, d);
    const t = S.t;
    let c, o = 1, y = S.y, fl = 0.1;
    const j = 0.9 + 0.2 * rng();
    if (t === T.MARSH) {
      c = mix3(C.marsh, C.marshStraw, smooth(0.45, 0.8, S.k));
      c = mul3(c, j * (0.8 + 0.3 * S.k));
    } else if (t === T.BANKMUD) { c = mul3(C.mudBank, j); }
    else if (t === T.MUD) { c = mul3(C.mud, j * (0.85 + 0.3 * (S.k - 0.5))); }
    else if (t === T.WET) { c = mul3(C.wet, j); o = 0.62; }
    else if (t === T.FAR) { c = mul3(C.farLand, j * (0.8 + 0.4 * S.k)); }
    else {
      // water: a thin veil (the mirror and the reflected sky show through), a little denser close in
      c = C.water; o = d < 60 ? 0.3 : d < 400 ? 0.2 : 0.13; fl = 0.02;
    }
    const ax = 0.85 + 0.5 * rng();
    out(x, y, -d, r * ax, r * fl, r * (1.8 - ax) * 0.8, c[0], c[1], c[2], o, 0, 0, 0, 1, KIND.GROUND);
    // sheen: a thin pale stroke along the line on the wet, the afterglow in the mud; on far water
    // a faint warm light, the glow band mirrored
    const room = out.n + (n - i) < cap;     // (the extras never push the chunk past its count)
    if (room && (t === T.WET || t === T.BANKMUD || t === T.RUNNEL || t === T.MUD) && rng() < (t === T.MUD ? 0.08 : 0.3)) {
      const g = mul3(C.gloss, 0.8 + 0.3 * rng());
      out(x, y + 0.02, -d, r * 1.6, r * 0.02, r * 0.18, g[0], g[1], g[2], 0.7, 0, 0, 0, 1, KIND.GROUND);
    }
    if (room && sheen > 0.05 && isWater(t) && d > 250 && rng() < 0.12) {
      L(out, x, y + 0.03, d, r * 2.2, r * 0.01, r * 0.3, [1.0, 0.62, 0.5], 0.05 * sheen);
    }
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// Set pieces: one per world cell (or none), the type cycling so neighbours differ.
// ---------------------------------------------------------------------------------------------
const PCELL = 1700;
const TYPES = ['refinery', 'cooling', 'port', 'gas', 'power', 'jetty'];
function piece(W, i) {
  let P = W.pieces.get(i);
  if (P !== undefined) return P;
  const r = makeRng(hashInts(W.ws, 500, i));
  P = null;
  if (r() > 0.18) {
    const k = ((i % 6) + 6) % 6;
    const type = TYPES[(k + (W.ws % 6) + (r() < 0.3 ? 3 : 0)) % 6];
    const wx = (i + 0.3 + 0.4 * r()) * PCELL;
    const cf = W.chF(wx);
    let d;
    if (type === 'port') d = cf + 20;                         // the quay face on the water
    else if (type === 'jetty') d = cf + 40;
    else d = cf + 110 + 420 * r();
    d = Math.min(d, 9000);
    P = { i, type, wx, d, cf, seed: hashInts(W.ws, 501, i), u: r(), v: r(), w: r() };
  }
  W.pieces.set(i, P);
  if (W.pieces.size > 400) W.pieces.delete(W.pieces.keys().next().value);
  return P;
}
const PSPLIT = 2650;
function* pieces(ctx, out, W, Ls, dLo, dHi) {
  const m = mirrorOut(out);
  for (const { i } of cellsAround(ctx, PCELL, 900)) {
    const P = piece(W, i);
    // (a works belongs to the far band from 2650 m: drawn whole by one band, inside its margin)
    if (!P || (P.d < PSPLIT) !== (dLo < PSPLIT)) continue;
    if (!near(ctx, P.wx - ctx.x0, 800)) continue;
    if (P.type === 'refinery') yield* refinery(ctx, m, W, Ls, P);
    else if (P.type === 'cooling') yield* coolingTowers(ctx, m, W, Ls, P);
    else if (P.type === 'port') yield* port(ctx, m, W, Ls, P);
    else if (P.type === 'gas') yield* gasworks(ctx, m, W, Ls, P);
    else if (P.type === 'power') yield* powerStation(ctx, m, W, Ls, P);
    else yield* jetty(ctx, m, W, Ls, P);
  }
  // the smaller works in the gaps between them
  for (const { i } of cellsAround(ctx, PCELL, 1900)) {
    const F = infillAt(W, i);
    if (!F || (F.d < PSPLIT) !== (dLo < PSPLIT)) continue;
    if (!near(ctx, F.wx - ctx.x0, F.w / 2 + 500)) continue;
    yield* infill(ctx, m, W, Ls, F);
  }
}

// A flat pad of made ground under a works: dark, opaque, over the far bank's own ground.
function* pad(ctx, out, cx, d0, w, dep, y, col = C.farLand) {
  const rng = ctx.rng;     // (only for the colour: never the caller's world rng, which every chunk must draw alike)
  // (coarser at a low budget, like everything else: unscaled, the pads under a power station and
  // its neighbouring works were a quarter of a mid chunk's whole allowance at 300k)
  const s = Math.max(2, 0.006 * (d0 + dep / 2)) / Math.sqrt(fineK(out));
  const nx = Math.max(2, Math.round(w / (s * 1.6))), nd = Math.max(1, Math.round(dep / (s * 1.2)));
  for (let a = 0; a < nx; a++) {
    const x = cx - w / 2 + (a + 0.5) * w / nx;
    if (x < -s || x > ctx.length + s) continue;
    for (let b = 0; b < nd; b++) {
      const c = jitter(col, rng, 0.15);
      out(x, y, -(d0 + (b + 0.5) * dep / nd), w / nx * 0.75, 0.2, dep / nd * 0.7, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.GROUND);
    }
    if (out.due()) yield;
  }
}
// A row of sodium lamps along x on posts (a perimeter road, a quay): MOVE.CHASE, so a wave of light
// runs along it. Posts are thin dark struts; each lamp has a faint pool on the ground.
function* lampRow(ctx, out, xa, xb, d, y0, H, step, c, Ls, salt) {
  if (!Ls.on) return;
  const r = lampR(d), sr = steelR(out, d) * 0.6;
  for (let wx = Math.ceil(xa / step) * step; wx <= xb; wx += step) {
    const x = wx - ctx.x0;
    if (x < -2 || x > ctx.length + 2) continue;
    if (worldHash(out.ctx, salt, wx) < 0.08) continue;     // a dead lamp now and then
    strut(out, x, y0, -d, x, y0 + H, -d, sr, C.steel, 2);
    glowPoint(out, x, y0 + H, d, c, r, 0.14, MOVE.CHASE);
    L(out, x, y0 + 0.15, d - 2, H * 0.9, 0.05, H * 0.5, c, 0.06, MOVE.CHASE);
    if (out.due()) yield;
  }
}
// Small work lamps scattered over a box of space (a refinery unit's platforms): steady, half white
// half sodium; they answer the kick by themselves.
// (seed is the caller's: every chunk draws the same lamps, and keeps its own)
function* workLamps(ctx, out, seed, cx, d, w, dep, y0, H, n, Ls) {
  if (!Ls.on) return;
  const rng = makeRng(seed), r0 = lampR(d) * 0.8;
  for (let k = 0; k < n; k++) {
    const x = cx + (rng() - 0.5) * w, dd = d + (rng() - 0.5) * dep, y = y0 + 2 + Math.pow(rng(), 1.6) * H;
    const u = rng(), c = u < 0.5 ? SODIUM : u < 0.8 ? WHITE : WARMW, rk = 0.7 + 0.6 * rng();
    if (x < -1 || x > ctx.length + 1) continue;
    glowPoint(out, x, y, dd, c, r0 * rk, 0.1);
    if (out.due()) yield;
  }
}
// A vertical cylinder shell (a column, a tank, a chimney): rings of splats round most of its
// circumference (so it holds at the sides of a pass), shaded with the afterglow on its +x limb.
//   rad(f) gives the radius at height fraction f. col is a colour or a function of f (a chimney's
//   bands). paint(f, th) -> null or [colour, opacity] lays a light over the shell (sodium on the foot).
function* shell(ctx, out, x, y0, d, H, rad, col, rim, s, paint, kind = KIND.BUILDING) {
  const rings = Math.max(3, Math.round(H / (s * 1.5)));
  const A0 = -0.3 * Math.PI, A1 = 1.3 * Math.PI;
  const colF = typeof col === 'function' ? col : null;
  for (let i = 0; i < rings; i++) {
    const f = (i + 0.5) / rings, R = rad(f), y = y0 + f * H;
    if (colF) col = colF(f);
    const nA = Math.max(4, Math.round((A1 - A0) * R / (s * 1.5)));
    for (let a = 0; a < nA; a++) {
      const th = A0 + (a + 0.5) / nA * (A1 - A0);
      const ct = Math.cos(th), st = Math.sin(th);
      const px = x + ct * R, pd = d - st * R;
      const kRim = smooth(0.55, 0.95, ct) * (0.6 + 0.4 * f);
      const k = 0.75 + 0.25 * st;
      const c = mix3(mul3(col, k), rim, kRim * 0.7);
      out(px, y, -pd, Math.min(s, R * 0.9), H / rings * 0.7, s * 0.4, c[0], c[1], c[2], 1, 0, 0, 0, 1, kind);
      if (paint) { const pp = paint(f, th); if (pp) L(out, px, y, pd - s * 0.5, s * 0.9, H / rings * 0.7, s * 0.3, pp[0], pp[1]); }
    }
    if (out.due()) yield;
  }
}

// ---- Cooling towers -------------------------------------------------------------------------
// Four to eight hyperboloid towers in two staggered rows, dark concrete with the afterglow on one
// limb and sodium on their feet; plumes from most of them (VAPOUR), rising and leaning downwind,
// lit warm from below; red lights on the rims.
function* coolingTowers(ctx, out, W, Ls, P) {
  const r = makeRng(hashInts(P.seed, 1));
  const n = 4 + Math.floor(r() * 5);
  const tall = 1 + 3.2 * (ctx.dials.scale || 0) * (P.u < 0.6 ? 1 : 0);
  const s = shellS(out, P.d, 1.1);
  const y0 = LV + 0.9;
  yield* pad(ctx, out, P.wx - ctx.x0, P.d - 90, 150 * Math.ceil(n / 2) + 200, 330, y0 - 0.1);
  yield* lampRow(ctx, out, P.wx - 75 * n - 60, P.wx + 75 * n + 60, P.d - 95, y0, 10, 38, SODIUM, Ls, 31);
  for (let k = 0; k < n; k++) {
    const row = k % 2, wx = P.wx + (Math.floor(k / 2) - (Math.ceil(n / 2) - 1) / 2) * 150 + row * 75, d = P.d + row * 130;
    const H = (110 + 30 * r()) * tall, Rb = 46 + 6 * r();
    const plume = r() < 0.75;
    const sd = r();
    yield* coolingTower(ctx, out, W, Ls, wx - ctx.x0, y0, d, H, Rb, plume, sd, tall, s, k);
  }
}
// One hyperboloid tower: the shell with sodium on its foot, lamps under the legs, red lights on
// the rim (they blink as a chorus, each tower's pair in its own group: a row of towers answers in
// turn), and its plume, whose heart pulses up it on the kick (plumeOf).
function* coolingTower(ctx, out, W, Ls, x, y0, d, H, Rb, plume, sd, tall, s, k = 0) {
  const Rw = Rb * 0.6, Rt = Rw * 1.1;
  if (!near(ctx, x, Rb + 300)) return;
  const rad = (f) => (f < 0.78 ? lerp(Rb, Rw, Math.pow(f / 0.78, 0.75)) : lerp(Rw, Rt, (f - 0.78) / 0.22));
  if (near(ctx, x, Rb + 5)) {
    // the shell, and the legs' dark gap at the foot
    yield* shell(ctx, out, x, y0, d, H, rad, C.concrete, C.concreteRim, s,
      Ls.on ? (f) => (f < 0.22 ? [LIT_PAINT, 0.3 * (1 - f / 0.22)] : null) : null);
    for (const o of [-0.45, 0, 0.45]) if (Ls.on) glowPoint(out, x + o * Rb, y0 + 4, d - Rb - 6, SODIUM, lampR(d), 0.12);
    if (Ls.on) for (const o of [-0.7, 0.7]) warnLight(out, x + o * Rt, y0 + H + 1.5, d - Rt * 0.5, lampR(d) * 1.5, (k * 3) & 7);
  }
  if (plume) yield* plumeOf(ctx, out, W, Ls, x, y0 + H, d, Rt, H, sd, tall);
}
// A red aircraft-warning light that blinks as one of the eight chorus groups g: a bright opaque
// core that swells by half again and lifts a little on its beat (and by a third on every kick, as
// all lights do), and a soft translucent halo that only takes the kick (a chorus splat is drawn
// opaque, so the halo cannot be one).
function warnLight(out, x, y, d, r, g) {
  L(out, x, y, d, r, r, r, RED, 1, chorus(g));
  L(out, x, y, d + 0.1, r * 4, r * 4, r * 1.5, RED, 0.12);
}
// The group of the k-th thing counted up a column (a puff of a plume, a warning light up a
// chimney, a vent along a rack) among n beat groups, so that the ones answering the beat appear
// to climb. The shader lights group g on beat t when fract(g / n + 0.382 t) <= 0.4: a run of
// neighbouring groups whose start steps back by 0.382 n groups a beat. Counting the groups DOWN
// the column (puff k in group -k mod n) turns that into a run of neighbouring puffs that steps UP
// the column, by about three puffs a beat in a chorus of eight and one or two in a grove of four.
// (Counted up, the same run falls.) Tabulated for beats 0..7 in the working notes.
const climb = (k, n) => (((-k) % n) + n) % n;

// A plume from a tower's mouth or a chimney: a body of puffs rising and spreading as they lean
// downwind (VAPOUR: it billows and never answers the beat), the lower part lit warm from below by
// the works' lights (a faint light over the pale vapour), and, from the mouth up to where the body
// begins, a train of eight puffs that do answer the beat. A splat has one motion class, so the
// billow and the beat live in different puffs. pulse: 'grove' (each puff swells by 42%, hops and
// brightens on the kick, one or two groups of four at a time; translucent), 'chorus' (swells by
// 55% and rises on the hats, three or four groups of eight; the shader draws a chorus splat
// opaque), or null (the old plume, all body). Puff k from the mouth takes group climb(k, n), so
// the answering puffs step up the train beat by beat: a pulse travelling up the plume.
function* plumeOf(ctx, out, W, Ls, x, y, d, R, H, sd, tall = 1, pulse = 'grove', col = C.plume, op = 1) {
  const r = makeRng(hashInts(Math.floor(x + ctx.x0), Math.floor(d), 77));
  const n = Math.max(18, Math.round(70 * Math.sqrt(tall) * Math.sqrt(Math.min(1, out.density))));
  const drift = W.wind * (0.8 + 0.6 * sd) * (tall > 1 ? 0.5 : 1);
  const rise = H * (1.4 + 0.8 * sd) * (tall > 1 ? 1.6 : 1);
  // the beating column's puffs, from the mouth up: each a little bigger than the one below and
  // stacked about one and a half of their radii apart, so each stays a lump of its own
  const np = 8, cR = [], cY = [];
  for (let k = 0, yy = 0; k < np; k++) {
    const rad = R * (0.36 + 0.42 * k / (np - 1)) * Math.sqrt(tall);
    yy += k ? 0.68 * (cR[k - 1] + rad) : rad * 0.9;
    cR.push(rad); cY.push(yy);
  }
  const fEnd = pulse ? cY[np - 1] / (rise * 0.85) : 0;
  for (let i = 0; i < n; i++) {
    const f = Math.pow((i + r()) / n, 0.8);
    const py = y + R * 0.2 + f * rise * (1 - 0.35 * f);
    const px = x + drift * f * f * rise * 1.3 + (r() - 0.5) * R * (0.6 + 1.6 * f);
    const rad = R * (0.75 + 1.8 * f) * (0.7 + 0.5 * r()) * Math.sqrt(tall);
    const pd = d + (r() - 0.5) * R * (0.8 + f);
    const g = 0.85 + 0.2 * r(), o = (0.6 - 0.42 * f) * (0.7 + 0.3 * r());
    // (with a beating column the body starts where the column ends, so the column's puffs stand
    // against the sky and their swelling changes the plume's outline)
    const thin = pulse ? smooth(fEnd * 0.7, fEnd * 1.2, f) : 1;
    if (thin > 0.02) out(px, py, -pd, rad, rad * 0.75, rad * 0.6, col[0] * g, col[1] * g, col[2] * g, thin * op * o, 0, 0, 0, 1, KIND.OTHER, MOVE.VAPOUR);
    // (lit from below: the works' sodium on the underside of the lower plume)
    if (Ls.on && f < 0.6 && thin > 0.02) L(out, px, py - rad * 0.25, pd - rad * 0.3, rad * 0.9, rad * 0.55, rad * 0.5, LIT_PAINT, 0.13 * (1 - f / 0.6) * thin, MOVE.VAPOUR);
    if (out.due()) yield;
  }
  if (!pulse) return;
  // the beating column: eight puffs from the mouth to where the billowing body takes over, a
  // little to either side in turn so each one makes a lump of the outline, each a lit top over a
  // shadowed underside (the shader brightens a darker thing more, so the shadow shows the beat).
  // (Inside the body, the first version's swelling puffs changed 3% of the plume's pixels from
  // beat to beat; standing clear of it as a train, 8 to 13%.)
  const ch = pulse === 'chorus', ng = ch ? 8 : 4;
  for (let k = 0; k < np; k++) {
    const u = k / (np - 1), rad = cR[k], py = y + R * 0.15 + cY[k], f = cY[k] / rise;
    const px = x + drift * f * f * rise * 1.3 + (k % 2 ? 1 : -1) * rad * 0.3 + (r() - 0.5) * R * 0.1;
    const g = (ch ? 0.98 : 1.02) + 0.06 * r(), sh = 0.72;
    const mv = ch ? chorus(climb(k, ng)) : grove(climb(k, ng)), o = ch ? 1 : op * (0.85 - 0.25 * u);
    out(px, py - rad * 0.28, -(d - R * 0.1), rad * 0.85, rad * 0.5, rad * 0.6, col[0] * g * sh, col[1] * g * sh, col[2] * g * sh, o, 0, 0, 0, 1, KIND.OTHER, mv);
    out(px, py + rad * 0.12, -(d - R * 0.2), rad * 0.9, rad * 0.62, rad * 0.6, col[0] * g, col[1] * g, col[2] * g, o, 0, 0, 0, 1, KIND.OTHER, mv);
    if (Ls.on && k < 5) L(out, px, py - rad * 0.4, d - R * 0.2 - rad * 0.5, rad * 0.8, rad * 0.4, rad * 0.4, LIT_PAINT, 0.12, MOVE.VAPOUR);
  }
}

// ---- Flare stack ----------------------------------------------------------------------------
// A tall thin derrick (three legs closing in, a platform under the tip) with a real flame at its
// tip that changes SHAPE with the music. The flame is built from three kinds of light:
//   - a hot core at the tip, a plain light: the whole flame's heart swells on the kick
//     (lightsOnKick), with a translucent body round it that billows (VAPOUR, no beat);
//   - eight tongues, each a chorus group of its own (FLAME_TONGUES below): a low skirt, two lobes
//     of the body, a mid tongue, a tall tip, a tip licking downwind and a side tongue either side.
//     On each hat the shader swells a run of three or four neighbouring groups by 55% and lifts
//     them by a third of their height, a different run each beat, so the flame is fat and low on
//     one beat (skirt, lobes, sides), tall on the next (mid tongue, tip), leaning and licking
//     downwind on the next. The tongues are opaque (the shader draws a chorus splat so);
//   - by night a wide glow (VAPOUR) and the glow on the smoke above, on the stack's head and on the
//     ground under it (plain lights, which swell on the kick).
// By day the flame burns too (it is a light and ignores the tint), without its glows.
// x (downwind, times the wind's sign), y above the stack's tip, w and h (half sizes), tilt
// (radians, + leans downwind), heat (0 orange, 1 yellow-white): all in units of the flame's size.
// The groups are dealt so that each beat's run (0-3, 5-0, 2-5, 7-2, 4-6, 1-3, 6-0, 3-5) makes a
// different silhouette (the working notes show beats 0 to 3).
const FLAME_TONGUES = [
  [7, 0.0, 1.4, 2.7, 1.1, 0.0, 0.85],    // a low wide skirt at the tip
  [1, -0.9, 2.8, 1.35, 2.3, -0.12, 0.7], // the body: its upwind lobe
  [5, 0.9, 2.6, 1.35, 2.1, 0.12, 0.7],   // the body: its downwind lobe
  [2, 0.4, 6.8, 1.05, 3.0, 0.15, 0.5],   // the mid tongue
  [4, 1.0, 11.8, 0.62, 3.3, 0.18, 0.25], // the tall tip
  [6, 3.6, 9.6, 0.55, 2.8, 0.75, 0.12],  // a tip licking downwind
  [0, -2.6, 4.4, 0.55, 2.1, -0.55, 0.35],// a side tongue upwind
  [3, 2.8, 4.8, 0.55, 2.3, 0.6, 0.35],   // a side tongue downwind
];
function* flareStack(ctx, out, W, Ls, x, y0, d, H, rng, dz) {
  const sr = steelR(out, d);
  const legR = Math.max(3, H * 0.045);
  // (every random number first: the caller's rng is a world one, drawn alike in every chunk)
  const logic = (ctx.dials.logic || 0) > 0.1 && rng() < 0.75;
  const hot = logic ? SURREAL_FLAME[Math.floor(rng() * SURREAL_FLAME.length)] : FLAME;
  const core = logic ? [1, 1, 1].map((v, i) => Math.min(1, 0.6 + 0.4 * hot[i])) : FLAMEC;
  const sm = [rng(), rng(), rng(), rng(), rng(), rng(), rng(), rng(), rng()];
  for (let k = 0; k < 3; k++) {
    const a = k * 2.1 + 0.4;
    strut(out, x + Math.cos(a) * legR, y0, -(d + Math.sin(a) * legR), x, y0 + H, -d, sr, C.steel, 6);
  }
  strut(out, x, y0, -d, x, y0 + H + 2, -d, sr * 0.8, C.steel, 6);
  // the platform under the tip, a ring, and the ladder's cage up one leg
  for (let a = 0; a < 6; a++) {
    const a0 = a / 6 * Math.PI * 2, a1 = (a + 1) / 6 * Math.PI * 2, pr = 2.2;
    strut(out, x + Math.cos(a0) * pr, y0 + H - 3, -(d + Math.sin(a0) * pr), x + Math.cos(a1) * pr, y0 + H - 3, -(d + Math.sin(a1) * pr), sr * 0.7, C.steel, 1);
  }
  const k = Math.max(1.4, 0.0017 * d);       // never smaller than a few pixels
  const top = y0 + H + 2, lean = W.wind, night = Ls.on || Ls.night >= 0.1;
  // the core, the flame's steady body (opaque, it swells on the kick with the core) and round them
  // by night a billowing translucent body
  L(out, x, top + 1.6 * k, d - 0.3, 1.2 * k, 2.2 * k, 1.2 * k, core, 1);
  const bc = mix3(hot, core, 0.45);
  L(out, x + lean * 0.5 * k, top + 4.4 * k, d + 0.2, 1.9 * k, 3.6 * k, 1.5 * k, bc, 1);
  if (night) {
    for (let i = 0; i < 4; i++) {
      const f = (i + 0.5) / 4;
      L(out, x + lean * f * f * 6 * k, top + 3 * k + f * 11 * k, d + 0.4, (3.4 - 1.6 * f) * k, 3.6 * k, 2.4 * k, hot, 0.45 - 0.25 * f, MOVE.VAPOUR);
    }
  }
  // the tongues: each a chorus group, a broad piece and a narrower one carried on up its tilt
  for (const [g, tx, ty, tw0, th, tilt, heat] of FLAME_TONGUES) {
    const tw = tw0 * 1.6, c = mix3(hot, core, heat), cTip = mix3(hot, core, heat * 0.4);
    const ang = -tilt * lean, q = quatRoll(ang), sa = Math.sin(-ang), ca = Math.cos(ang);
    const px = x + tx * lean * k, py = top + ty * k;
    out(px, py, -d, tw * k, th * k, tw * 0.8 * k, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], KIND.LIGHT, chorus(g));
    const up = th * 1.1 * k;
    out(px + sa * up, py + ca * up, -d, tw * 0.55 * k, th * 0.7 * k, tw * 0.5 * k, cTip[0], cTip[1], cTip[2], 1, q[0], q[1], q[2], q[3], KIND.LIGHT, chorus(g));
  }
  if (night) {
    L(out, x + lean * 3 * k, top + 8 * k, d + 1, 16 * k, 20 * k, 8 * k, hot, 0.12, MOVE.VAPOUR);
    L(out, x + lean * 6 * k, top + 14 * k, d + 2, 46 * k, 40 * k, 20 * k, hot, 0.045, MOVE.VAPOUR);
    // the flame's light on the stack's head and on the ground under it
    for (let i = 0; i < 3; i++) L(out, x, top - (2 + i * 5) * k * 0.6, d - 0.5, 1.4 * k, 2.4 * k, 1.2 * k, hot, 0.2 - 0.05 * i);
    L(out, x, y0 + 0.4, d - 2, Math.max(14, H * 0.35), 0.08, Math.max(10, H * 0.25), hot, 0.07);
  }
  // smoke above, dark, with the flame's glow on its underside (by night)
  for (let i = 0; i < 9; i++) {
    const f = (i + sm[i]) / 9, py = top + 24 * k + f * 90 * k, px = x + lean * (10 + f * f * 120) * k, rad = (8 + 26 * f) * k;
    out(px, py, -(d + 3), rad, rad * 0.7, rad * 0.5, C.smoke[0], C.smoke[1], C.smoke[2], 0.35 * (1 - 0.6 * f), 0, 0, 0, 1, KIND.OTHER, MOVE.VAPOUR);
    if (night && f < 0.55) L(out, px, py - rad * 0.3, d + 1, rad * 0.9, rad * 0.55, rad * 0.4, hot, 0.12 * (1 - f / 0.55), MOVE.VAPOUR);
  }
  if (out.due()) yield;
}

// ---- Refinery -------------------------------------------------------------------------------
// A tangle of process units: distillation columns, spheres, low storage tanks, pipe racks along x
// with lamps strung along them (CHASE), hundreds of small work lamps, and one or two flare stacks.
function* refinery(ctx, out, W, Ls, P) {
  const r = makeRng(hashInts(P.seed, 2));
  const y0 = LV + 0.9, cx = P.wx - ctx.x0, d0 = P.d, Wd = 700 + 400 * P.u;
  const sr = steelR(out, d0), s = shellS(out, d0);
  yield* pad(ctx, out, cx, d0 - 120, Wd + 100, 420, y0 - 0.1);
  yield* lampRow(ctx, out, P.wx - Wd / 2 - 40, P.wx + Wd / 2 + 40, d0 - 130, y0, 9, 34, SODIUM, Ls, 32);
  // pipe racks: two long runs along x at 7 and 11 m, legs every 18 m, lamps along them
  for (let rk = 0; rk < 2; rk++) {
    const dr = d0 - 60 + rk * 150, xa = cx - Wd * 0.45, xb = cx + Wd * (0.25 + 0.2 * r());
    for (const hy of [7, 11]) {
      for (let xs = Math.max(xa, -40); xs < Math.min(xb, ctx.length + 40); xs += 40) strut(out, xs, y0 + hy, -dr, Math.min(xs + 40, xb), y0 + hy, -dr, sr * 1.4, C.steel, 3);
    }
    for (let xs = xa; xs <= xb; xs += 18) if (xs > -2 && xs < ctx.length + 2) strut(out, xs, y0, -dr, xs, y0 + 11.5, -dr, sr, C.steel, 2);
    if (Ls.on) for (let xs = xa; xs <= xb; xs += 22) {
      const h = worldHash(ctx, 36, xs + ctx.x0, rk);
      if (xs > -2 && xs < ctx.length + 2 && h < 0.8) glowPoint(out, xs + 4, y0 + 12.5, dr - 1, h < 0.5 ? SODIUM : WHITE, lampR(dr) * 0.9, 0.12, MOVE.CHASE);
    }
    if (out.due()) yield;
  }
  // process units: clusters of columns with platforms, a lamp on each platform
  const units = 7 + Math.floor(r() * 5);
  for (let u = 0; u < units; u++) {
    const e = makeRng(hashInts(P.seed, 20, u));
    const ux = cx + (e() - 0.5) * Wd * 0.85, ud = d0 + (e() - 0.5) * 220;
    const nc = 2 + Math.floor(e() * 4), fh = 14 + 10 * e(), nl = Math.round(40 + 50 * e());
    for (let c = 0; c < nc; c++) {
      const r = makeRng(hashInts(P.seed, 21, u, c));
      const x = ux + (c - nc / 2) * (7 + 6 * r()), d = ud + (r() - 0.5) * 20, H = 28 + 48 * r(), R = 1.8 + 2.6 * r();
      if (!near(ctx, x, 6)) continue;
      if (out.due()) yield;
      strut(out, x, y0, -d, x, y0 + H, -d, Math.max(R, sr), mix3(C.steel, C.steelRim, 0.15), Math.max(2, Math.round(H / Math.max(R * 2, s))));
      strut(out, x + R * 0.7, y0 + H * 0.1, -(d - 0.5), x + R * 0.7, y0 + H, -(d - 0.5), Math.max(R * 0.25, sr * 0.6), C.steelRim, 3);   // the lit limb
      if (Ls.on) {
        for (let pl = 6 + 6 * r(); pl < H; pl += 15 + 10 * r()) glowPoint(out, x + (r() - 0.5) * R * 2, y0 + pl, d - R - 0.5, r() < 0.55 ? SODIUM : WHITE, lampR(d) * 0.8, 0.1);
        if (H > 45) glowPoint(out, x, y0 + H + 1, d, RED, lampR(d), 0.1);
      }
    }
    // the unit's steel: a frame of struts round the columns
    const fw = nc * 9;
    if (near(ctx, ux, fw)) {
      for (const lv of [fh * 0.5, fh]) strut(out, ux - fw / 2, y0 + lv, -(ud - 6), ux + fw / 2, y0 + lv, -(ud - 6), sr, C.steel, 4);
      for (let k = 0; k <= 3; k++) { const xx = ux - fw / 2 + k * fw / 3; strut(out, xx, y0, -(ud - 6), xx, y0 + fh, -(ud - 6), sr, C.steel, 2); }
    }
    yield* workLamps(ctx, out, hashInts(P.seed, 22, u), ux, ud, fw + 20, 40, y0, 26, nl, Ls);
    if (out.due()) yield;
  }
  // spheres on legs, pale, rim lit
  const ns = 2 + Math.floor(r() * 4), sx0 = cx + (r() - 0.5) * Wd * 0.5, sd0 = d0 + 90;
  for (let k = 0; k < ns; k++) {
    const R = 8 + 3 * r(), x = sx0 + k * (R * 2.6), d = sd0 + (k % 2) * 25;
    if (!near(ctx, x, R)) continue;
    yield* sphere(ctx, out, x, y0 + 4 + R, d, R, s * 0.8);
    for (const o of [-0.6, 0.6]) strut(out, x + o * R, y0, -(d - R * 0.5), x + o * R * 0.8, y0 + 4 + R * 0.5, -(d - R * 0.5), sr, C.steel, 2);
    if (Ls.on) glowPoint(out, x, y0 + 2.5, d - R - 2, SODIUM, lampR(d), 0.14);
  }
  // (the counts drawn first, the flares drawn next: where a mid chunk's allowance runs out at a low
  // budget, it is the back of the works that goes, never the flame)
  const nt = 3 + Math.floor(r() * 4), tfx = cx + (r() - 0.5) * Wd * 0.2, units2 = 3 + Math.floor(r() * 4);
  const nch = 1 + (r() < 0.5 ? 1 : 0), nf = 1 + (r() < 0.5 ? 1 : 0);
  // flare stacks: one or two, tall, at the side of the works
  for (let k = 0; k < nf; k++) {
    const r = makeRng(hashInts(P.seed, 24, k));
    const x = cx + (k ? -1 : 1) * Wd * (0.42 + 0.08 * r()), d = d0 + 40 + 100 * r(), H = 100 + 35 * r();
    if (!near(ctx, x, 500)) continue;
    yield* flareStack(ctx, out, W, Ls, x, y0, d, H, r);
  }
  // the tank farm at the back, in its bund, over most of the works' length
  yield* tankFarm(ctx, out, tfx, d0 + 170, nt * 80 + 120, 170, y0, Ls, hashInts(P.seed, 23), s * 1.2, sr);
  // a second rank of process units behind the first, lower, and a banded chimney or two over the
  // furnaces, their plumes pulsing up them
  for (let u = 0; u < units2; u++) {
    const e = makeRng(hashInts(P.seed, 25, u));
    yield* columnUnit(ctx, out, cx + (e() - 0.5) * Wd * 0.9, d0 + 110 + 40 * e(), y0, Ls, hashInts(P.seed, 26, u), s, sr, 1.1);
  }
  for (let k = 0; k < nch; k++) {
    const e = makeRng(hashInts(P.seed, 27, k));
    const x = cx + (e() - 0.5) * Wd * 0.6, H = 90 + 40 * e();
    yield* chimney(ctx, out, W, Ls, x, y0, d0 + 60 + 60 * e(), H, H * 0.05, H * 0.035, s, true, e() < 0.8, k * 3);
  }
}
function* sphere(ctx, out, x, y, d, R, s) {
  const n = Math.max(12, Math.round(4 * Math.PI * R * R / (s * s * 2.4) * 0.65));
  const rr = makeRng(hashInts(Math.floor(x * 7), Math.floor(d), 5));
  for (let i = 0; i < n; i++) {
    let ux = rr() * 2 - 1, uy = rr() * 2 - 1, uz = rr() * 2 - 1;
    const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
    if (uz < -0.2) uz = -uz;
    const k = 0.6 + 0.3 * uz + 0.2 * uy, rim = smooth(0.5, 0.9, ux);
    const c = mix3(mul3(C.tankPale, k), C.concreteRim, rim * 0.6);
    out(x + ux * R, y + uy * R, -(d - uz * R), s, s, s * 0.4, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.BUILDING);
    if (out.due()) yield;
  }
}

// ---- Container port -------------------------------------------------------------------------
// A quay along x at the water's edge: ship-to-shore cranes (portal legs, a boom over the water
// down or raised, an A-frame, red lights on top, a row of lamps along the boom), high-mast
// floodlights in a row (CHASE), stacks of coloured containers under them, and a ship alongside.
function* port(ctx, out, W, Ls, P) {
  const r = makeRng(hashInts(P.seed, 3));
  const y0 = LV + 2.2, cx = P.wx - ctx.x0, dq = P.d, Lq = 700 + 400 * P.u;
  const sr = steelR(out, dq), s = shellS(out, dq);
  yield* pad(ctx, out, cx, dq, Lq + 60, 380, y0 - 0.15);
  // the quay's edge: a pale concrete line with lamps
  for (let x = cx - Lq / 2; x < cx + Lq / 2; x += s * 2) { if (x > -2 && x < ctx.length + 2) out(x, y0 - 1, -dq, s * 1.3, 1.1, 0.6, 0.26, 0.26, 0.27, 1, 0, 0, 0, 1, KIND.BUILDING); if (out.due()) yield; }
  // high masts with floodlights, in a row
  if (Ls.on) {
    const step = 90;
    for (let wx = Math.ceil((P.wx - Lq / 2) / step) * step; wx <= P.wx + Lq / 2; wx += step) {
      const x = wx - ctx.x0, d = dq + 110;
      if (x < -2 || x > ctx.length + 2) continue;
      strut(out, x, y0, -d, x, y0 + 35, -d, sr, C.steel, 4);
      for (const o of [-2.5, 0, 2.5]) glowPoint(out, x + o, y0 + 35, d - 1, WHITE, lampR(d) * 0.9, 0.12, MOVE.CHASE);
      L(out, x, y0 + 0.3, d - 20, 45, 0.1, 40, WARMW, 0.05, MOVE.CHASE);
    }
  }
  // container stacks: blocks of rows behind the quay, faces floodlit
  const blocks = Math.round(Lq / 70);
  for (let b = 0; b < blocks; b++) {
    const r = makeRng(hashInts(P.seed, 30, b));
    const bx = cx - Lq / 2 + (b + 0.5) * Lq / blocks, bd = dq + 70 + 80 * r(), tiers = 2 + Math.floor(r() * 4);
    const rows = 3 + Math.floor(r() * 3);
    if (!near(ctx, bx, 40)) continue;
    for (let rw = 0; rw < rows; rw++) {
      const dd = bd + rw * 14;
      for (let cnt = 0; cnt < 5; cnt++) {
        const x = bx - 30 + cnt * 12.5;
        const ht = Math.max(1, tiers - (r() < 0.3 ? 1 : 0));
        for (let t = 0; t < ht; t++) {
          const ci = Math.floor(r() * BOX.length), c = BOX[ci];
          const y = y0 + 1.3 + t * 2.6;
          out(x, y, -dd, 6, 1.25, 1.2, c[0] * 0.8, c[1] * 0.8, c[2] * 0.8, 1, 0, 0, 0, 1, KIND.BUILDING, STILL);
          if (Ls.on && rw === 0) L(out, x, y, dd - 1.3, 5.6, 1.1, 0.3, BOXLIT[ci], 0.16 + 0.1 * r());
        }
      }
      if (out.due()) yield;      // (a yard of stacks after the pad and the quay's edge ran past a thousand splats in one slice)
    }
    // a yard gantry straddling the block's rows: legs at the front and back of the block, a girder
    // across them, the trolley's cab with its lamps
    const gx = bx - 30 + 62 * r(), gOn = r() < 0.6, gH = y0 + 3 + tiers * 2.6 + 5, ga = bd - 5, gb = bd + rows * 14 - 7;
    if (gOn) {
      const gc = [0.42, 0.34, 0.12];
      for (const o of [-6, 6]) for (const gd of [ga, gb]) strut(out, gx + o, y0, -gd, gx + o, gH, -gd, sr, gc, 3);
      for (const o of [-6, 6]) strut(out, gx + o, gH, -ga, gx + o, gH, -gb, sr * 1.2, gc, 3);
      out(gx, gH - 1, -(ga + (gb - ga) * 0.4), 3, 1.4, 2.5, gc[0], gc[1], gc[2], 1, 0, 0, 0, 1, KIND.BUILDING, STILL);
      if (Ls.on) { for (const o of [-6, 6]) glowPoint(out, gx + o, gH - 1.5, ga - 0.5, WHITE, lampR(bd) * 0.8, 0.12); warnLight(out, gx, gH + 1, ga, lampR(bd), (b * 3) & 7); }
    }
    if (out.due()) yield;
  }
  // cranes along the quay
  const nCr = 3 + Math.floor(r() * 4);
  for (let k = 0; k < nCr; k++) {
    const e = makeRng(hashInts(P.seed, 31, k));
    const x = cx + (k - (nCr - 1) / 2) * (Lq / nCr) + (e() - 0.5) * 20;
    const up = e() < 0.35, walk = (ctx.dials.topology || 0) > 0.2 && k === 0 && P.v < 0.6;
    if (!near(ctx, x, 80)) continue;
    if (walk) yield* crane(ctx, out, x, y0, Math.max(330, W.chN(P.wx) - 160), false, true, Ls);
    else yield* crane(ctx, out, x, y0, dq + 8, up, false, Ls);
  }
  // the ship alongside, part of the quay's length
  if (P.w < 0.8) yield* ship(ctx, out, cx + (P.v - 0.5) * Lq * 0.3, dq - 22, 'box', Ls, hashInts(P.seed, 32), 220 + 80 * P.w);
}
// A ship-to-shore crane at (x, d): legs either side of the quay rails (along d), a boom over the
// water toward the camera at 45 m, raised to near upright when `up`, an A-frame with stays.
// `walk`: the dreamlike crane out on the mud, legs splayed mid-stride.
function* crane(ctx, out, x, y0, d, up, walk, Ls) {
  const sr = steelR(out, d) * 1.3, c = mix3(C.steel, [0.3, 0.12, 0.1], 0.3);
  const gw = 13, gd = 15;                // half the leg spread along x and d
  const legs = [[-gw, -gd], [gw, -gd], [-gw, gd], [gw, gd]];
  const bY = y0 + 46, top = y0 + 72;
  for (const [lx, ld] of legs) {
    const st = walk ? (lx < 0 ? 1 : -1) * (ld < 0 ? 9 : -9) : 0;
    strut(out, x + lx + st, walk ? LV : y0, -(d + ld + st * 0.5), x + lx * 0.8, bY, -(d + ld * 0.8), sr, c, 6);
  }
  for (const ld of [-gd, gd]) { strut(out, x - gw, y0 + 14, -(d + ld), x + gw, y0 + 14, -(d + ld), sr, c, 3); strut(out, x - gw, bY, -(d + ld), x + gw, bY, -(d + ld), sr, c, 3); }
  for (const lx of [-gw * 0.8, gw * 0.8]) strut(out, x + lx, bY, -(d - gd), x + lx, bY, -(d + gd), sr, c, 3);
  // the A-frame
  for (const lx of [-gw * 0.6, gw * 0.6]) { strut(out, x + lx, bY, -(d - gd * 0.8), x + lx * 0.5, top, -(d + 4), sr, c, 4); strut(out, x + lx, bY, -(d + gd * 0.8), x + lx * 0.5, top, -(d + 4), sr, c, 4); }
  // the boom: 55 m out over the water and a 25 m back reach; raised, it stands from the hinge
  const reach = 58, back = 26;
  let tip, tail;
  if (up) { tip = [x, bY + reach * 0.94, d - gd - reach * 0.33]; tail = [x, bY, d + gd + back]; }
  else { tip = [x, bY + 1, d - gd - reach]; tail = [x, bY, d + gd + back]; }
  const hinge = [x, bY, d - gd];
  for (const lx of [-2.2, 2.2]) {
    strut(out, hinge[0] + lx, hinge[1], -hinge[2], tip[0] + lx, tip[1], -tip[2], sr, c, 7);
    strut(out, tail[0] + lx, tail[1], -tail[2], hinge[0] + lx, hinge[1], -hinge[2], sr, c, 4);
  }
  // stays from the A-frame top to the boom's tip
  strut(out, x, top, -(d + 4), tip[0], tip[1], -tip[2], sr * 0.5, c, 6, 1, KIND.WIRE);
  // the machinery house on the back reach
  out(x, bY + 3, -(d + gd + 8), 7, 3, 6, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.BUILDING, STILL);
  if (Ls.on || walk) {
    const rr = lampR(d);
    // (the red lights blink as a chorus: the A-frame's and the boom tip's in groups four apart, so
    // they take turns, and each crane by its place along the quay)
    const cg = ((Math.round((x + ctx.x0) / 23) % 8) + 8) % 8;
    warnLight(out, x, top + 1, d + 4, rr * 1.2, cg);
    warnLight(out, tip[0], tip[1] + 1, tip[2], rr * 1.1, (cg + 4) & 7);
    // lamps along the boom (they chase, crane after crane), and floods under it onto the ship
    for (let k = 1; k <= 6; k++) {
      const f = k / 7;
      const px = hinge[0] + (tip[0] - hinge[0]) * f, py = hinge[1] + (tip[1] - hinge[1]) * f - 1, pd = hinge[2] + (tip[2] - hinge[2]) * f;
      glowPoint(out, px + 2.4, py, pd, k % 2 ? WHITE : SODIUM2, rr * 0.8, 0.1, MOVE.CHASE);
    }
    if (!up) L(out, x, y0 + 8, d - gd - 25, 16, 10, 20, WARMW, 0.06);
  }
  if (out.due()) yield;
}

// Faces of a box, as thin splats lying in each face (a box drawn as deep splats smears sideways at
// the edges of the frame): the face toward the line at distance dd, from xa to xb and ya to yb.
function* face(o, xa, xb, ya, yb, dd, s, c, k = 1) {
  const nu = Math.max(1, Math.round((xb - xa) / (s * 1.5))), nv = Math.max(1, Math.round((yb - ya) / (s * 1.5)));
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const g = k * (0.9 + 0.1 * (j / nv));
    o(xa + (i + 0.5) * (xb - xa) / nu, ya + (j + 0.5) * (yb - ya) / nv, -dd, (xb - xa) / nu * 0.7, (yb - ya) / nv * 0.7, s * 0.25, c[0] * g, c[1] * g, c[2] * g, 1, 0, 0, 0, 1, KIND.BUILDING);
    if (o.due()) yield;
  }
}
// An end of a box at x, from da to db (distance) and ya to yb; and a flat top at y.
function* endFace(o, x, ya, yb, da, db, s, c) {
  const nu = Math.max(1, Math.round((db - da) / (s * 1.5))), nv = Math.max(1, Math.round((yb - ya) / (s * 1.5)));
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    o(x, ya + (j + 0.5) * (yb - ya) / nv, -(da + (i + 0.5) * (db - da) / nu), s * 0.25, (yb - ya) / nv * 0.7, (db - da) / nu * 0.7, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.BUILDING);
    if (o.due()) yield;
  }
}
function* topFace(o, xa, xb, y, da, db, s, c) {
  const nu = Math.max(1, Math.round((xb - xa) / (s * 1.5))), nv = Math.max(1, Math.round((db - da) / (s * 1.5)));
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    o(xa + (i + 0.5) * (xb - xa) / nu, y, -(da + (j + 0.5) * (db - da) / nv), (xb - xa) / nu * 0.7, s * 0.25, (db - da) / nv * 0.7, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.BUILDING);
    if (o.due()) yield;
  }
}

// A ship broadside to the line, bow toward +x or -x. type: 'box' (containers, accommodation aft),
// 'tanker' (low, a pipe deck and a catwalk, accommodation aft), 'coaster' (small, under way).
// Navigation lights: masthead white, red to port and green to starboard (which one shows depends
// on the way she heads), a stern light, deck floods; lit windows in the superstructure. Drawn as
// faces (her side, the ends, the deck), all STILL; the mirror draws her again in the water.
function* ship(ctx, out, x, d, type, Ls, seed, len) {
  const r = makeRng(seed), o = withMove(out, STILL);
  const dir = r() < 0.5 ? 1 : -1;
  const free = type === 'tanker' ? 7 : type === 'box' ? 11 : 4.5, beam = type === 'coaster' ? 12 : 34;
  const s = shellS(out, d, 0.9), y0 = LV;
  if (!near(ctx, x, len / 2 + 10)) return;
  const df = d - beam / 2;
  // the hull's side: dark, a red boot-topping at the waterline, the bow rising and drawn in
  const n = Math.max(6, Math.round(len / (s * 1.4)));
  for (let i = 0; i < n; i++) {
    const f = (i + 0.5) / n, px = x + (f - 0.5) * len;
    const bow = dir > 0 ? f : 1 - f;
    const hh = free + (bow > 0.88 ? (bow - 0.88) * 26 : 0);
    const inset = bow > 0.86 ? (bow - 0.86) * 7 * beam * 0.5 : 0;
    o(px, y0 + 0.5, -(df + inset), len / n * 0.7, 0.55, s * 0.3, C.hullRed[0], C.hullRed[1], C.hullRed[2], 1, 0, 0, 0, 1, KIND.BUILDING);
    for (let y = 1.4; y < hh; y += s * 1.4) o(px, y0 + y, -(df + inset), len / n * 0.7, Math.min(s * 0.8, hh - y + 0.3), s * 0.3, C.hull[0], C.hull[1], C.hull[2], 1, 0, 0, 0, 1, KIND.BUILDING);
    if (out.due()) yield;
  }
  yield* endFace(o, x - dir * len * 0.5, y0, y0 + free, df, d + beam / 2, s, mul3(C.hull, 0.9));
  yield* topFace(o, x - len * 0.45, x + len * 0.45, y0 + free, df, d + beam / 2, s * 1.4, mix3(C.hull, C.superW, 0.15));
  // superstructure aft: a block, its face toward us pale, its ends
  const ax = x - dir * len * 0.38, aw = type === 'coaster' ? 9 : 16, ah = type === 'coaster' ? 7 : type === 'box' ? 22 : 17;
  const ad = type === 'coaster' ? beam * 0.35 : beam * 0.4;
  yield* face(o, ax - aw / 2, ax + aw / 2, y0 + free, y0 + free + ah, d - ad, s, C.superW);
  for (const e of [-1, 1]) yield* endFace(o, ax + e * aw / 2, y0 + free, y0 + free + ah, d - ad, d + ad, s, mul3(C.superW, e * dir > 0 ? 0.6 : 0.85));
  yield* topFace(o, ax - aw / 2, ax + aw / 2, y0 + free + ah, d - ad, d + ad, s, mul3(C.superW, 0.7));
  const top = y0 + free + ah;
  strut(o, ax, top, -d, ax, top + 9, -d, steelR(out, d), C.steel, 2);
  if (type !== 'tanker') strut(o, x + dir * len * 0.33, y0 + free, -d, x + dir * len * 0.33, y0 + free + 13, -d, steelR(out, d), C.steel, 2);
  if (Ls.on) {
    const rr = lampR(d) * 0.8;
    // windows in rows on the superstructure's face
    for (let y = 3; y < ah - 1; y += 2.8) for (let k = 0; k < 6; k++) if (r() < 0.55) L(out, ax - aw / 2 + (k + 0.5) * aw / 6, y0 + free + y, d - ad - 0.4, Math.max(0.5, aw / 16), Math.max(0.35, rr * 0.6), 0.2, WINDOW, 0.9);
    glowPoint(out, ax, top + 9.5, d, WHITE, rr * 1.1, 0.12);                          // masthead (aft)
    glowPoint(out, x + dir * len * 0.33, y0 + free + 13.5, d, WHITE, rr, 0.12);        // masthead (fore)
    glowPoint(out, ax + dir * aw * 0.5, top - 2, d - ad - 1, dir > 0 ? GREEN : RED, rr, 0.14);
    glowPoint(out, x - dir * len * 0.5, y0 + free + 2, d, WARMW, rr * 0.8, 0.1);        // stern
    // deck floods along her length
    for (let k = 0; k < 5; k++) { const px = x + (k - 2) * len * 0.17; glowPoint(out, px, y0 + free + 4, df + 2, SODIUM2, rr * 0.7, 0.1); }
  }
  // the cargo: stacks of containers (each stack a face and a top), lit by the floods; or a
  // tanker's pipe deck and catwalk
  if (type === 'box' || type === 'coaster') {
    const nb = Math.floor(len * (type === 'box' ? 0.6 : 0.45) / 13);
    for (let i = 0; i < nb; i++) {
      const px = x + dir * (len * 0.1 + i * 13) - dir * len * 0.26;
      const ht = type === 'box' ? 2 + Math.floor(r() * 4) : 1 + Math.floor(r() * 2);
      for (let t = 0; t < ht; t++) {
        const ci = Math.floor(r() * BOX.length), c = mul3(BOX[ci], 0.8), y = y0 + free + t * 2.6;
        yield* face(o, px - 6, px + 6, y, y + 2.5, df + 1.5, Math.max(s, 1.2), c);
        if (Ls.on && r() < 0.7) L(out, px, y + 1.25, df + 1.2, 5.6, 1.1, 0.3, BOXLIT[ci], 0.3);
      }
      yield* topFace(o, px - 6, px + 6, y0 + free + ht * 2.6, df + 1.5, d + beam / 2 - 2, Math.max(s, 2), mul3(BOX[(i * 3) % BOX.length], 0.5));
      if (out.due()) yield;
    }
  } else if (type === 'tanker') {
    strut(o, x - len * 0.35, y0 + free + 2, -d, x + len * 0.4, y0 + free + 2, -d, steelR(out, d) * 1.5, C.steelRim, 10);
    if (Ls.on) for (let k = 0; k < 8; k++) glowPoint(out, x + (k - 3.5) * len * 0.1, y0 + free + 3, d - 4, SODIUM, lampR(d) * 0.6, 0.08);
  }
}

// ---- Gasworks -------------------------------------------------------------------------------
// Two or three gasholders: a ring of slender columns tied by ring girders at each storey, a single
// zigzag of bracing in every other bay (crossed bracing in every bay read as a solid dark block at
// a kilometre), and the bell inside at some height of its travel: a pale drum with a shallow dome,
// lit on its +x limb by the afterglow and on its foot by sodium.
function* gasworks(ctx, out, W, Ls, P) {
  const r = makeRng(hashInts(P.seed, 4));
  const y0 = LV + 0.9, n = 2 + (r() < 0.5 ? 1 : 0);
  const sr = steelR(out, P.d), s = shellS(out, P.d);
  yield* pad(ctx, out, P.wx - ctx.x0, P.d - 80, 150 * n + 160, 260, y0 - 0.1);
  yield* lampRow(ctx, out, P.wx - 85 * n - 50, P.wx + 85 * n + 50, P.d - 90, y0, 8, 36, SODIUM, Ls, 33);
  for (let k = 0; k < n; k++) {
    const r = makeRng(hashInts(P.seed, 40, k));
    const R = 32 + 12 * r(), H = (46 + 22 * r()) * (1 + 1.5 * (ctx.dials.scale || 0) * (k === 1 ? 1 : 0));
    const x = P.wx - ctx.x0 + (k - (n - 1) / 2) * 150, d = P.d + (k % 2) * 40;
    const bf = 0.2 + 0.72 * r(), lit = r() < 0.7;
    yield* gasholder(ctx, out, Ls, x, d, R, H, bf, lit, y0, sr, s, k);
  }
  // the works' tanks and a sawtooth shed beside the holders
  yield* tankFarm(ctx, out, P.wx - ctx.x0 + 75 * n + 90, P.d + 10, 160, 120, y0, Ls, hashInts(P.seed, 41), s, sr);
  yield* sawShed(ctx, out, P.wx - ctx.x0 - 75 * n - 90, P.d - 30, 110, 40, 10, y0, Ls, s, sr, hashInts(P.seed, 42));
}
// One gasholder at (x, d): R its radius, H the frame's height, bf how far up its travel the bell
// stands (0..1 of H). Its two red lights blink as a chorus pair.
function* gasholder(ctx, out, Ls, x, d, R, H, bf, lit, y0, sr, s, k = 0) {
  {
    const bh = H * bf;
    if (!near(ctx, x, R + 4)) return;
    const cols = 16, levels = 3 + Math.floor(H / 32), col = mix3(C.steel, C.steelRim, 0.2);
    for (let c = 0; c < cols; c++) {
      const a = (c / cols) * Math.PI * 2, front = Math.sin(a) > -0.2;
      const px = x + Math.cos(a) * R, pd = d - Math.sin(a) * R;
      strut(out, px, y0, -pd, px, y0 + H + 2, -pd, sr * 1.4, col, Math.max(3, Math.round(H / 8)));
      if (out.due()) yield;
      if (front && c % 2 === 0) {
        const a2 = a + Math.PI * 2 / cols, qx = x + Math.cos(a2) * R, qd = d - Math.sin(a2) * R;
        for (let l = 0; l < levels; l++) {
          const ya = y0 + l * H / levels, yb = y0 + (l + 1) * H / levels;
          if (l % 2) strut(out, px, ya, -pd, qx, yb, -qd, sr * 0.5, C.steel, 3);
          else strut(out, qx, ya, -qd, px, yb, -pd, sr * 0.5, C.steel, 3);
        }
      }
    }
    for (let l = 1; l <= levels; l++) {
      const y = y0 + l * H / levels;
      for (let c = 0; c < cols; c++) {
        const a = (c / cols) * Math.PI * 2, a2 = a + Math.PI * 2 / cols;
        strut(out, x + Math.cos(a) * R, y, -(d - Math.sin(a) * R), x + Math.cos(a2) * R, y, -(d - Math.sin(a2) * R), sr * (l === levels ? 1.4 : 1), col, 3);
        if (out.due()) yield;
      }
    }
    // the bell, and its dome: rings closing in a little above the drum
    yield* shell(ctx, out, x, y0, d, bh, () => R - 2.5, [0.34, 0.38, 0.34], C.concreteRim, s,
      Ls.on && lit ? (f) => (f < 0.3 ? [LIT_PAINT, 0.22 * (1 - f / 0.3)] : null) : null);
    yield* shell(ctx, out, x, y0 + bh, d, Math.max(2.5, R * 0.1), (f) => (R - 2.5) * Math.sqrt(1 - 0.75 * f * f), [0.3, 0.33, 0.3], C.concreteRim, s, null);
    if (Ls.on) {
      warnLight(out, x - R * 0.7, y0 + H + 2.5, d - R * 0.7, lampR(d) * 1.2, (2 * k) & 7);
      warnLight(out, x + R * 0.7, y0 + H + 2.5, d - R * 0.7, lampR(d) * 1.2, (2 * k + 4) & 7);
      if (lit) for (const o of [-0.5, 0.4]) glowPoint(out, x + o * R, y0 + 4, d - R - 4, SODIUM, lampR(d), 0.14);
    }
    if (out.due()) yield;
  }
}

// ---- Power station --------------------------------------------------------------------------
// A long dark turbine hall and a taller boiler house, two or three tall chimneys with red lights
// stacked up them, a thin plume, rows of sodium-lit windows high in the hall.
function* powerStation(ctx, out, W, Ls, P) {
  const r = makeRng(hashInts(P.seed, 5));
  const y0 = LV + 0.9, cx = P.wx - ctx.x0, d = P.d, s = shellS(out, d);
  const tall = 1 + 2.5 * (ctx.dials.scale || 0);
  yield* pad(ctx, out, cx, d - 120, 560, 300, y0 - 0.1);
  yield* lampRow(ctx, out, P.wx - 280, P.wx + 280, d - 120, y0, 9, 40, SODIUM, Ls, 34);
  // halls: boxes faced with splats (front and the two ends), dark brick
  const box = function* (bx, bd, w, dep, h, col) {
    if (!near(ctx, bx, w / 2 + 5)) return;
    const nu = Math.max(2, Math.round(w / (s * 1.5))), nv = Math.max(2, Math.round(h / (s * 1.5)));
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const c = mul3(col, 0.85 + 0.15 * (j / nv));
      out(bx - w / 2 + (i + 0.5) * w / nu, y0 + (j + 0.5) * h / nv, -(bd - dep / 2), w / nu * 0.7, h / nv * 0.7, s * 0.3, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.BUILDING);
      if (out.due()) yield;
    }
    const nd = Math.max(2, Math.round(dep / (s * 1.5)));
    for (const sg of [-1, 1]) for (let i = 0; i < nd; i++) for (let j = 0; j < nv; j++) {
      const c = sg > 0 ? mix3(mul3(col, 0.9), C.concreteRim, 0.35) : mul3(col, 0.7);
      out(bx + sg * w / 2, y0 + (j + 0.5) * h / nv, -(bd - dep / 2 + (i + 0.5) * dep / nd), s * 0.3, h / nv * 0.7, dep / nd * 0.7, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.BUILDING);
      if (out.due()) yield;
    }
    if (out.due()) yield;
  };
  const hallW = 220 + 80 * r();
  yield* box(cx, d, hallW, 50, 32, C.brick);
  yield* box(cx + hallW * 0.15, d + 60, 120, 60, 58, mul3(C.brick, 0.9));
  if (Ls.on) {
    // windows: a long clerestory band, sodium, broken into bays
    for (let k = 0, wx = cx - hallW / 2 + 6; wx < cx + hallW / 2 - 6; wx += 7.5, k++) if (wx > -2 && wx < ctx.length + 2 && hashInts(P.seed, 50, k) % 10 < 7) L(out, wx, y0 + 24, d - 25.5, 2.6, 2.2, 0.3, SODIUM2, 0.55);
  }
  // chimneys
  const nch = 2 + (r() < 0.4 ? 1 : 0);
  const plumeU = r(), plumeOn = r() < 0.8;
  for (let k = 0; k < nch; k++) {
    const x = cx + hallW * 0.15 + (k - (nch - 1) / 2) * 45, dd = d + 120, H = (170 + 40 * hashInts(P.seed, 51, k) / 4294967296) * tall, Rb = 9, Rt = 6.5;
    if (near(ctx, x, 12)) {
      // banded red and white at the top; six levels of red lights, each level a chorus group counted
      // down the stack, so on each beat the lit ones are a little higher up it than the beat before
      const band = (f) => (f < 0.8 ? C.concrete : (Math.floor((f - 0.8) / 0.05) % 2 ? C.bandWhite : C.bandRed));
      yield* shell(ctx, out, x, y0, dd, H, (f) => lerp(Rb, Rt, f), band, C.concreteRim, s, null);
      if (Ls.on) for (let lv = 1; lv <= 6; lv++) for (const o of [-1, 1]) warnLight(out, x + o * lerp(Rb, Rt, lv / 6), y0 + H * lv / 6 - 2, dd - 3, lampR(dd), climb(lv + k * 2, 8));
    }
    if (k === 0 && plumeOn) yield* plumeOf(ctx, out, W, Ls, x, y0 + H, dd, Rt * 2.2, H * 0.35, plumeU, tall);
  }
  // the switchyard in front of the hall, where the pylon lines leave
  yield* substation(ctx, out, cx - hallW * 0.3, d - 100, 120, y0, Ls, s, steelR(out, d), hashInts(P.seed, 52));
}

// ---- Jetty and tanker -----------------------------------------------------------------------
// A trestle running out from the far bank over the water, a jetty head along x with loading arms
// and lamps (CHASE), a tanker moored on its near side, and a tank farm ashore behind.
function* jetty(ctx, out, W, Ls, P) {
  const r = makeRng(hashInts(P.seed, 6));
  const y0 = LV, cx = P.wx - ctx.x0, cf = P.cf, dh = Math.max(W.chN(P.wx) + 200, cf - 260 - 120 * P.u, P.d >= PSPLIT ? 2330 : 0);
  const sr = steelR(out, dh), s = shellS(out, dh);
  const deck = y0 + 7;
  // the trestle: two rails out from the bank, legs every 20 m
  for (const o of [-3, 3]) strut(out, cx + o, deck, -cf, cx + o, deck, -dh, sr * 1.2, C.steel, Math.max(6, Math.round((cf - dh) / 12)));
  for (let dd = dh; dd < cf; dd += 20) strut(out, cx, y0 - 0.2, -dd, cx, deck, -dd, sr, C.steel, 2);
  if (Ls.on) for (let dd = dh + 15; dd < cf; dd += 30) glowPoint(out, cx + 3.5, deck + 4, dd, SODIUM, lampR(dd) * 0.7, 0.1);
  // the head: a platform 200 m along x, legs, loading arms
  const hw = 180 + 60 * r();
  for (let x = cx - hw / 2; x < cx + hw / 2; x += s * 1.5) if (x > -2 && x < ctx.length + 2) out(x, deck, -dh, s, 0.8, 8, 0.12, 0.12, 0.13, 1, 0, 0, 0, 1, KIND.BUILDING, STILL);
  for (let x = cx - hw / 2; x <= cx + hw / 2; x += 18) strut(out, x, y0 - 0.2, -dh, x, deck, -dh, sr, C.steel, 2);
  for (let k = 0; k < 4; k++) {
    const x = cx + (k - 1.5) * 22;
    strut(out, x, deck, -dh, x, deck + 16, -dh, sr, C.steel, 3);
    strut(out, x, deck + 16, -dh, x + 6, deck + 9, -(dh - 10), sr, C.steel, 3);
  }
  yield* lampRow(ctx, out, P.wx - hw / 2, P.wx + hw / 2, dh - 4, deck, 6, 20, SODIUM2, Ls, 35);
  // the tanker alongside
  const sx = cx + (r() - 0.5) * 40, sl = 230 + 50 * r(), nt = 4 + Math.floor(r() * 4), y1 = LV + 0.9, flare = r() < 0.6, fH = 70 + 20 * r();
  yield* ship(ctx, out, sx, dh - 32, 'tanker', Ls, hashInts(P.seed, 60), sl);
  // the tank farm ashore
  yield* pad(ctx, out, cx, cf + 30, nt * 70 + 80, 260, y1 - 0.1);
  yield* tankFarm(ctx, out, cx, cf + 70, nt * 70 + 60, 190, y1, Ls, hashInts(P.seed, 61), s * 1.1, sr);
  if (flare) yield* flareStack(ctx, out, W, Ls, cx + hw * 0.6 + 60, y1, cf + 220, fH, makeRng(hashInts(P.seed, 62)));
}

// ---------------------------------------------------------------------------------------------
// Plant: the pieces a works is assembled from, drawn at any distance. They make up the works
// along the line (nearWorks, 60 to 290 m out) and the smaller works filling the gaps between the
// set pieces on the far bank (infill), and they fill out the set pieces themselves. Everything is
// placed from the caller's world seed, so every chunk draws a thing alike and keeps its own part.
// ---------------------------------------------------------------------------------------------
// The surface splat size for plant at distance d: about 4 px at close range (shellS's 2 px would
// cost 4 times the splats on a tank at 150 m), shellS's size from the mid band on.
const plantS = (out, d) => Math.max(0.4, (d < 600 ? 0.0042 : 0.0016) * d) / Math.sqrt(fineK(out));

// A storage tank: a shell, a shallow cone roof (or a floating roof: none), a stair spiralling up
// the face toward the line with its handrail, a rail round the rim, a lamp at the stair head.
function* tank(ctx, out, x, y0, d, R, H, col, s, sr, Ls, lit, cone) {
  if (!near(ctx, x, R + 3)) return;
  // (by night a floodlight on the bund lights the foot of the face toward the line)
  yield* shell(ctx, out, x, y0, d, H, () => R, col, C.concreteRim, s,
    Ls.on && lit ? (f, th) => (f < 0.45 && Math.sin(th) > 0.2 ? [LIT_PAINT, 0.2 * (1 - f / 0.45) * Math.sin(th)] : null) : null);
  if (cone) yield* shell(ctx, out, x, y0 + H, d, Math.max(0.8, R * 0.14), (f) => R * (1 - 0.8 * f), mul3(col, 0.82), C.concreteRim, s, null);
  // the stair: from the foot at the +x side, round the front, to the top at the -x side (none past
  // 2 km at the default budget, nearer at a low one: there a whole tank is a few pixels, and its
  // stair and rail were most of its splats)
  const nst = d < 2000 * fineK(out) ? Math.max(6, Math.round(H / 1.6)) : 0, Rs = R + 0.5;
  for (let i = 0; i < nst; i++) {
    const a0 = 0.12 * Math.PI + (i / nst) * 0.85 * Math.PI, a1 = 0.12 * Math.PI + ((i + 1) / nst) * 0.85 * Math.PI;
    const ya = y0 + (i / nst) * H, yb = y0 + ((i + 1) / nst) * H;
    strut(out, x + Math.cos(a0) * Rs, ya, -(d - Math.sin(a0) * Rs), x + Math.cos(a1) * Rs, yb, -(d - Math.sin(a1) * Rs), sr * 1.2, C.steel, 1);
    strut(out, x + Math.cos(a0) * Rs, ya + 1.1, -(d - Math.sin(a0) * Rs), x + Math.cos(a1) * Rs, yb + 1.1, -(d - Math.sin(a1) * Rs), sr * 0.6, C.steel, 1);
  }
  // the rim rail over the front half
  for (let a = 0; a < (nst ? 6 : 0); a++) {
    const a0 = a / 6 * Math.PI, a1 = (a + 1) / 6 * Math.PI;
    strut(out, x + Math.cos(a0) * R, y0 + H + 1, -(d - Math.sin(a0) * R), x + Math.cos(a1) * R, y0 + H + 1, -(d - Math.sin(a1) * R), sr * 0.6, C.steel, 1);
  }
  if (Ls.on && lit) glowPoint(out, x + Math.cos(0.97 * Math.PI) * Rs, y0 + H + 2, d - Math.sin(0.97 * Math.PI) * Rs, WHITE, lampR(d) * 0.8, 0.12);
  if (out.due()) yield;
}
// A tank farm: rows of tanks inside a bund (a low grassed earth wall round the whole farm, to hold
// a spill), lamps along the bund's front. w along x, dep in depth, front at d0.
function* tankFarm(ctx, out, cx, d0, w, dep, y0, Ls, seed, s, sr) {
  const r = makeRng(seed);
  const R = 7 + 7 * r(), gap = 5 + 4 * r(), per = Math.max(1, Math.floor((w - 10) / (2 * R + gap)));
  // (past 3 km the rows behind the first are hidden by it from a bank 3 m up: one row)
  const rows = d0 > 3000 ? 1 : Math.max(1, Math.min(3, Math.floor((dep - 10) / (2 * R + gap))));
  const tone = r(), cone = r() < 0.6;
  const base = tone < 0.45 ? C.tankPale : tone < 0.75 ? C.tankGreen : mix3(C.tankPale, C.rust, 0.25);
  // the bund: front and both ends (the back is never seen), 1.8 m of dark grassed earth
  const bs = Math.max(s, 0.8), bh = 1.8;
  // (a yield inside each run: a long bund after a wide pad was over a thousand splats in one slice)
  for (let x = cx - w / 2; x < cx + w / 2; x += bs * 1.4) { if (x > -bs && x < ctx.length + bs) out(x, y0 + bh * 0.5, -d0, bs, bh * 0.5, bs * 0.8, C.bund[0], C.bund[1], C.bund[2], 1, 0, 0, 0, 1, KIND.GROUND); if (out.due()) yield; }
  for (const e of [-1, 1]) { const x = cx + e * w / 2; if (near(ctx, x, 2)) for (let dd = d0; dd < d0 + dep; dd += bs * 1.4) { out(x, y0 + bh * 0.5, -dd, bs * 0.8, bh * 0.5, bs, C.bund[0] * 0.85, C.bund[1] * 0.85, C.bund[2] * 0.85, 1, 0, 0, 0, 1, KIND.GROUND); if (out.due()) yield; } }
  if (out.due()) yield;
  for (let j = 0; j < rows; j++) for (let i = 0; i < per; i++) {
    const e = makeRng(hashInts(seed, 7, j, i));
    const x = cx - w / 2 + 5 + R + i * (2 * R + gap) + (j % 2) * (R * 0.5), d = d0 + 5 + R + j * (2 * R + gap);
    const H = R * (0.8 + 0.6 * e()), col = jitter(base, e, 0.08), lit = e() < 0.6;
    if (x + R > cx + w / 2) continue;
    yield* tank(ctx, out, x, y0, d, R, H, col, s, sr, Ls, lit, cone);
  }
  yield* lampRow(ctx, out, ctx.x0 + cx - w / 2, ctx.x0 + cx + w / 2, d0 - 4, y0, 8, 26, SODIUM, Ls, seed & 1023);
}
// A process unit: two to five columns (lagged in aluminium, or dark steel), each with platforms
// ringed by rails every 8 to 12 m and small lamps on them, a ladder up its face, a red warning light
// on the tall ones; beside them an open steel structure of three or four floors with lamps strung
// along each walkway. ux at the unit's middle, ud its front.
function* columnUnit(ctx, out, ux, ud, y0, Ls, seed, s, sr, hk = 1) {
  const e = makeRng(seed);
  const nc = 2 + Math.floor(e() * 4), floors = 3 + Math.floor(e() * 2), fh = 6, fw = nc * 9 + 6, fd = 10;
  // the structure: legs at its corners and every 6 m along, beams at each floor, front and back
  if (near(ctx, ux, fw / 2 + 4)) {
    const fx = ux - fw / 2 - 4;
    for (let xx = fx - fw / 2; xx <= fx + fw / 2 + 0.1; xx += fw / Math.round(fw / 6)) {
      for (const dd of [ud, ud + fd]) strut(out, xx, y0, -dd, xx, y0 + floors * fh, -dd, sr, C.steel, floors);
    }
    for (let f = 1; f <= floors; f++) {
      const y = y0 + f * fh;
      for (const dd of [ud, ud + fd]) strut(out, fx - fw / 2, y, -dd, fx + fw / 2, y, -dd, sr, C.steel, Math.max(2, Math.round(fw / 6)));
      strut(out, fx - fw / 2, y + 1.1, -ud, fx + fw / 2, y + 1.1, -ud, sr * 0.5, C.steel, Math.max(2, Math.round(fw / 6)));
      // a vessel or an exchanger on some floors: a short horizontal drum
      if (e() < 0.5) strut(out, fx - fw * 0.3, y + 1.2, -(ud + fd * 0.5), fx + fw * 0.1, y + 1.2, -(ud + fd * 0.5), 1.1, mix3(C.insul, C.steel, 0.4), 4, 1, KIND.BUILDING);
      if (Ls.on) for (let xx = fx - fw / 2 + 2; xx < fx + fw / 2; xx += 4.5) if (hashInts(seed, 9, f, Math.round(xx)) % 10 < 7) L(out, xx, y + 2.2, ud - 0.3, lampR(ud) * 0.7, lampR(ud) * 0.7, lampR(ud) * 0.7, (f + Math.round(xx)) % 3 ? SODIUM2 : WHITE, 1);
    }
    if (out.due()) yield;
  } else for (let f = 1; f <= floors; f++) e();
  for (let c = 0; c < nc; c++) {
    const r = makeRng(hashInts(seed, 21, c));
    // (mostly squat, a few tall: a stand of tall pale columns read as a skyline of towers)
    const x = ux + (c - (nc - 1) / 2) * 9 + (r() - 0.5) * 2, d = ud + 4 + r() * 10, H = (16 + 26 * Math.pow(r(), 1.8)) * hk, R = 1.3 + 1.6 * r();
    const lag = r() < 0.45, col = lag ? C.insul : mix3(C.steel, C.steelRim, 0.2), g = Math.floor(r() * 8);
    const p0 = 5 + 4 * r(), pstep = 8 + 4 * r(), lampU = r();
    if (!near(ctx, x, R + 3)) continue;
    yield* shell(ctx, out, x, y0, d, H, (f) => (f > 0.97 ? R * 0.8 : R), col, C.concreteRim, Math.min(s, R * 0.9), null);
    // the ladder up its face
    for (const o of [-0.35, 0.35]) strut(out, x + o, y0, -(d - R - 0.5), x + o, y0 + H, -(d - R - 0.5), sr * 0.5, C.steel, Math.max(2, Math.round(H / 8)));
    // platforms: a ring at the deck and a rail a metre over it, round the front
    let k = 0;
    for (let pl = p0; pl < (d < 2500 * fineK(out) ? H - 2 : 0); pl += pstep, k++) {
      for (let a = 0; a < 5; a++) {
        const a0 = a / 5 * Math.PI, a1 = (a + 1) / 5 * Math.PI, pr = R + 1.3;
        for (const yy of [pl, pl + 1.1]) strut(out, x + Math.cos(a0) * pr, y0 + yy, -(d - Math.sin(a0) * pr), x + Math.cos(a1) * pr, y0 + yy, -(d - Math.sin(a1) * pr), sr * (yy === pl ? 1 : 0.5), C.steel, 1);
      }
      if (Ls.on) for (const a of [0.3, 0.7]) glowPoint(out, x + Math.cos(a * Math.PI) * (R + 1.2), y0 + pl + 2, d - Math.sin(a * Math.PI) * (R + 1.2), (k + (a < 0.5 ? 0 : 1) + (lampU < 0.5 ? 0 : 1)) % 2 ? WHITE : SODIUM, lampR(d) * 0.75, 0.1);
    }
    if (Ls.on && H > 34) warnLight(out, x, y0 + H + 0.8, d, lampR(d) * 1.1, g);
    if (out.due()) yield;
  }
}
// A chimney: a tapering concrete or brick shell, its top third banded red and white, warning lights
// at levels up it (each level a chorus group counted down the stack, so the blink climbs it), and a
// plume whose heart pulses up it (plumeOf, on the hats: opaque little puffs in a translucent body).
function* chimney(ctx, out, W, Ls, x, y0, d, H, Rb, Rt, s, banded, plume, k = 0) {
  if (near(ctx, x, Rb + 2)) {
    const col = banded ? (f) => (f < 0.66 ? C.concrete : (Math.floor((f - 0.66) / 0.068) % 2 ? C.bandWhite : C.bandRed)) : C.concrete;
    yield* shell(ctx, out, x, y0, d, H, (f) => lerp(Rb, Rt, f), col, C.concreteRim, Math.min(s, Rt * 0.9), null);
    if (Ls.on) {
      const lv = Math.max(3, Math.min(6, Math.round(H / 25)));
      for (let l = 0; l < lv; l++) {
        const f = (l + 1) / lv, y = y0 + H * f - (l === lv - 1 ? 1.5 : 0), R = lerp(Rb, Rt, f) + 0.3;
        for (const o of [-1, 0, 1]) warnLight(out, x + o * R * 0.9, y, d - R * (o ? 0.4 : 1), lampR(d) * 0.9, climb(l + k, 8));
      }
      glowPoint(out, x, y0 + 3, d - Rb - 3, SODIUM, lampR(d), 0.14);
    }
  }
  if (plume) yield* plumeOf(ctx, out, W, Ls, x, y0 + H, d, Rt * 2.4, H * 0.5, (k * 0.37) % 1, 1, 'chorus', mix3(C.plume, C.smoke, 0.25), 0.9);
}
// A shed with a sawtooth roof: the ridges run away from the line, so the front gable is a row of
// teeth (a slope rising along x, then the steep glazed face dropping back); a ridge strut along
// each tooth's top gives the roof depth from the sides of a pass. By night the glazing glows.
function* sawShed(ctx, out, cx, d, w, dep, h, y0, Ls, s, sr, seed) {
  if (!near(ctx, cx, w / 2 + 2)) return;
  const e = makeRng(seed);
  const tw = 8 + 4 * e(), th = 2.6 + 1.4 * e(), nt = Math.max(2, Math.round(w / tw)), tW = w / nt;
  const wall = jitter(C.shed, e, 0.1), xa = cx - w / 2;
  const nu = Math.max(2, Math.round(w / (s * 1.4)));
  for (let i = 0; i < nu; i++) {
    const x = xa + (i + 0.5) * w / nu;
    if (x < -s || x > ctx.length + s) continue;
    const u = ((x - xa) % tW) / tW, top = h + th * u;
    const nv = Math.max(2, Math.round(top / (s * 1.4)));
    for (let j = 0; j < nv; j++) {
      const y = (j + 0.5) * top / nv, roof = y > h, g = roof ? 0.75 : 0.9 + 0.12 * ((j % 3) === 0 ? 1 : 0);
      const c = roof ? C.shedRoof : wall;
      out(x, y0 + y, -d, w / nu * 0.72, top / nv * 0.72, s * 0.3, c[0] * g, c[1] * g, c[2] * g, 1, 0, 0, 0, 1, KIND.BUILDING);
    }
    if (out.due()) yield;
  }
  // the ends: plain walls, the +x one in the afterglow
  for (const sg of [-1, 1]) yield* endFace(out, cx + sg * w / 2, y0, y0 + h, d, d + dep, s * 1.3, sg > 0 ? mix3(wall, C.concreteRim, 0.3) : mul3(wall, 0.7));
  // ridges, and the glazing on each tooth's steep face
  for (let t = 1; t <= nt; t++) {
    const x = xa + t * tW;
    if (!near(ctx, x, 2)) continue;
    strut(out, x, y0 + h + th, -d, x, y0 + h + th, -(d + dep), sr, C.shedRoof, Math.max(2, Math.round(dep / 6)));
    for (let k = 0; k < 3; k++) {
      const dd = d + (k + 0.5) * dep / 3;
      if (Ls.on) L(out, x - 0.2, y0 + h + th * 0.5, dd, 0.12, th * 0.35, dep / 6 * 0.8, WINDOW, 0.35);
      else out(x - 0.2, y0 + h + th * 0.5, -dd, 0.12, th * 0.35, dep / 6 * 0.8, 0.16, 0.18, 0.22, 1, 0, 0, 0, 1, KIND.BUILDING);
    }
  }
  // a roller door or two on the front, lit by a lamp over it
  for (let k = 0; k < 2; k++) {
    const x = xa + (0.25 + 0.5 * k) * w;
    if (!near(ctx, x, 3)) continue;
    yield* face(out, x - 2.6, x + 2.6, y0, y0 + 4.8, d - 0.2, Math.min(s, 0.9), [0.12, 0.12, 0.13]);
    if (Ls.on) glowPoint(out, x, y0 + 5.4, d - 0.6, SODIUM2, lampR(d) * 0.8, 0.16);
  }
}
// Silos in a row under a head house, and a conveyor in a clad gallery climbing to the head house
// on trestles from the ground some way along the line; lamps along the gallery chase.
function* silos(ctx, out, cx, d, y0, Ls, s, sr, seed, dir) {
  const e = makeRng(seed);
  const n = 3 + Math.floor(e() * 3), R = 4 + 1.6 * e(), H = 24 + 10 * e(), cl = 60 + 30 * e();
  const xa = cx - (n - 1) * R, hh = 6;
  for (let k = 0; k < n; k++) if (near(ctx, xa + k * 2 * R, R + 1)) yield* shell(ctx, out, xa + k * 2 * R, y0, d + R, H, (f) => (f < 0.08 ? R * (0.6 + 5 * f) : R), C.silo, C.concreteRim, Math.min(s, R * 0.6), null);
  // the head house: a box along the top
  if (near(ctx, cx, n * R + 2)) {
    yield* face(out, xa - R, xa + (n - 1) * 2 * R + R, y0 + H, y0 + H + hh, d + 1, s, mul3(C.shed, 0.9));
    if (Ls.on) for (let k = 0; k < n; k++) L(out, xa + k * 2 * R, y0 + H + hh * 0.5, d + 0.7, 0.6, 0.45, 0.1, WINDOW, 0.9);
  }
  // the gallery: from the ground at the far end up to the head house
  const gx0 = cx + dir * (n * R + cl), gx1 = cx + dir * (n * R - 1), gy0 = y0 + 2, gy1 = y0 + H + hh * 0.5, gd = d + 2;
  if (near(ctx, (gx0 + gx1) / 2, Math.abs(gx0 - gx1) / 2 + 3)) {
    strut(out, gx0, gy0, -gd, gx1, gy1, -gd, 1.3, mul3(C.shed, 0.75), Math.max(4, Math.round(cl / 3)), 1, KIND.BUILDING);
    strut(out, gx0, gy0 + 1.6, -gd, gx1, gy1 + 1.6, -gd, sr * 0.8, C.steel, Math.max(3, Math.round(cl / 8)));
    for (let t = 0.2; t < 1; t += 0.2) {
      const x = gx0 + (gx1 - gx0) * t, y = gy0 + (gy1 - gy0) * t;
      for (const o of [-1.5, 1.5]) strut(out, x, y0, -(gd + o), x, y - 1.2, -gd, sr, C.steel, 2);
    }
    if (Ls.on) for (let t = 0.08; t < 1; t += 0.12) glowPoint(out, gx0 + (gx1 - gx0) * t, gy0 + (gy1 - gy0) * t - 1.6, gd - 1.6, SODIUM, lampR(d) * 0.7, 0.12, MOVE.CHASE);
    if (out.due()) yield;
  }
}
// A substation: two rows of portal gantries along x carrying the busbars, transformers between
// them (dark boxes with pale bushings), a few lamps; where a pylon line comes to it, it ends here.
function* substation(ctx, out, cx, d, w, y0, Ls, s, sr, seed) {
  const e = makeRng(seed);
  const n = Math.max(2, Math.round(w / 14)), xa = cx - (n - 1) * 7;
  for (const dd of [d, d + 22]) {
    for (let k = 0; k < n; k++) {
      const x = xa + k * 14;
      if (!near(ctx, x, 9)) continue;
      for (const o of [-4, 4]) strut(out, x, y0, -(dd + o), x, y0 + 12, -(dd + o), sr, mul3(C.steelRim, 0.6), 3);
      strut(out, x, y0 + 12, -(dd - 5), x, y0 + 12, -(dd + 5), sr, mul3(C.steelRim, 0.6), 2);
    }
    for (const o of [-3, 0, 3]) strut(out, Math.max(-5, xa), y0 + 11.3, -(dd + o), Math.min(ctx.length + 5, xa + (n - 1) * 14), y0 + 11.3, -(dd + o), Math.max(0.03, 0.0004 * d), [0.1, 0.1, 0.1], Math.max(2, Math.round((n - 1) * 14 / 6)), 0.9, KIND.WIRE);
  }
  for (let k = 0; k < Math.max(1, n >> 1); k++) {
    const x = xa + 7 + k * 28, tr = 2.6 + e();
    if (!near(ctx, x, 6)) continue;
    yield* face(out, x - tr, x + tr, y0, y0 + tr * 1.5, d + 11, s, [0.16, 0.17, 0.16]);
    for (const o of [-1, 0, 1]) strut(out, x + o * tr * 0.6, y0 + tr * 1.5, -(d + 11), x + o * tr * 0.6, y0 + tr * 1.5 + 2.2, -(d + 11), Math.max(0.12, sr), [0.6, 0.55, 0.5], 1, 1, KIND.BUILDING);
    if (Ls.on) glowPoint(out, x, y0 + 6, d + 9, WHITE, lampR(d) * 0.8, 0.14);
  }
  if (out.due()) yield;
}
// A pipe rack along the line from xa to xb (world x) at distance d: portal bents every 8 m with
// two tiers of pipes (lagged aluminium, rust, dark steel), lamps on every other bent (they chase,
// a wave of light running along the rack), and steam vents on short stacks above the top tier,
// each vent a chorus group counted down along x (climb), so the vents puff in turn: on each beat a
// run of three or four neighbouring vents swells, and the run moves about three vents on along +x
// (the train's way, 120 m a beat: much faster than the land scrolls) from one beat to the next.
// The vents' small clouds are opaque (chorus); a wisp of vapour over each billows.
function* pipeRack(ctx, out, xa, xb, d, y0, Ls, seed, sr, ventEvery = 40, lean = 1) {
  const x0 = Math.max(xa - ctx.x0, -6), x1 = Math.min(xb - ctx.x0, ctx.length + 6);
  if (x1 <= x0) return;
  const pr = makeRng(seed);
  // (kept low and thin: at 60 to 100 m a rack at eye height stands across the far bank's works, so
  // the pipes are lines with sky between them, not a band)
  const pipes = [];
  for (let k = 0; k < 5; k++) {
    const u = pr();
    pipes.push({ y: k < 3 ? 5.0 : 7.4, o: k < 3 ? (k - 1) * 1.4 : (k - 3.5) * 2, r: k < 3 ? 0.13 + 0.17 * pr() : 0.1 + 0.08 * pr(), c: u < 0.45 ? C.insul : u < 0.75 ? C.rust : C.steel });
  }
  for (const p of pipes) {
    // (a segment a few pixels long at any range: at 8 km, 2.2 m segments cost 1200 splats a rack)
    const len = x1 - x0, n = Math.max(2, Math.round(len / Math.max(2.2, 0.006 * d)));
    strut(out, x0, y0 + p.y + p.r, -(d + p.o), x1, y0 + p.y + p.r, -(d + p.o), p.r, p.c, n, 1, KIND.BUILDING);
    if (out.due()) yield;
  }
  // (past 1.5 km only every third bent: at 8 m apart they were a solid fringe of sub-pixel struts)
  const bs = d > 1500 ? 24 : 8;
  for (let wx = Math.ceil(xa / bs) * bs; wx <= xb; wx += bs) {
    const x = wx - ctx.x0;
    if (x < -2 || x > ctx.length + 2) continue;
    if (d < 4000) {
      for (const o of [-2.2, 2.2]) strut(out, x, y0, -(d + o), x, y0 + 7.6, -(d + o), sr, C.steel, 2);
      for (const yy of [5.0, 7.4]) strut(out, x, y0 + yy, -(d - 2.4), x, y0 + yy, -(d + 2.4), sr, C.steel, 1);
    }
    if (Ls.on) {
      // a lamp on every other bent, chasing; and a walkway lamp under the lower tier on the rest
      if ((wx / 8) % 2 === 0) { if (worldHash(ctx, 811, wx) < 0.85) glowPoint(out, x, y0 + 8.3, d - 2.6, worldHash(ctx, 812, wx) < 0.6 ? SODIUM : WHITE, lampR(d) * 0.85, 0.12, MOVE.CHASE); }
      else if (worldHash(ctx, 817, wx) < 0.8) L(out, x, y0 + 4.6, d - 2.5, lampR(d) * 0.6, lampR(d) * 0.6, lampR(d) * 0.6, worldHash(ctx, 818, wx) < 0.5 ? SODIUM2 : WHITE, 1);
    }
    if (out.due()) yield;
  }
  // the vents: a short stack over the top tier and a column of steam puffs leaning downwind
  for (let wx = Math.ceil(xa / ventEvery) * ventEvery; wx <= xb; wx += ventEvery) {
    const h = worldHash(ctx, 813, wx), h2 = worldHash(ctx, 814, wx), x = wx - ctx.x0 + 3;
    if (h > 0.7 || x < -8 || x > ctx.length + 8) continue;
    const g = climb(Math.round(wx / ventEvery), 8), top = y0 + 7.4 + 2 + 3 * h2;
    strut(out, x, y0 + 7.4, -d, x, top, -d, Math.max(0.12, sr), C.steel, 2);
    const ps = Math.max(0.3, 0.005 * d);
    for (let k = 0; k < 4; k++) {
      const pz = ps * (1 + 0.5 * k), py = top + ps + k * ps * 2 + 0.12 * k * k * ps, gk = 0.92 - 0.05 * k;
      out(x + lean * 0.45 * k * k * ps, py, -d, pz, pz * 0.8, pz * 0.8, C.steam[0] * gk, C.steam[1] * gk, C.steam[2] * gk, 1, 0, 0, 0, 1, KIND.OTHER, chorus(g));
    }
    out(x + lean * 4 * ps, top + 12 * ps, -d, ps * 3.5, ps * 2, ps * 2, C.steam[0], C.steam[1], C.steam[2], 0.22, 0, 0, 0, 1, KIND.OTHER, MOVE.VAPOUR);
    if (Ls.on) L(out, x, top + ps * 3, d - ps, ps * 2, ps * 3, ps, LIT_PAINT, 0.1, MOVE.VAPOUR);
  }
}
// A high mast of floodlights over a works: a tall pole and a crown of sodium lamps, and the pool
// of their light on the ground. Plain lights (they swell on the kick).
function floodMast(ctx, out, x, y0, d, H, sr, Ls) {
  if (!near(ctx, x, 30)) return;
  strut(out, x, y0, -d, x, y0 + H, -d, sr, C.steel, 3);
  if (!Ls.on) return;
  for (const o of [-1.6, 0, 1.6]) glowPoint(out, x + o, y0 + H, d - 0.5, SODIUM2, lampR(d), 0.14);
  L(out, x, y0 + 0.4, d - 8, H * 0.8, 0.06, H * 0.5, SODIUM, 0.07);
}

// One unit of plant, U = { type, wx, w, d, seed } (wx its middle, d its front), at any distance.
function* plantUnit(ctx, out, W, Ls, U, y0, s, sr) {
  const x = U.wx - ctx.x0, e = makeRng(hashInts(U.seed, 3));
  const a = e(), b = e(), c = e(), f = e();
  if (U.type === 'tanks') yield* tankFarm(ctx, out, x, U.d, U.w, U.dep || 90, y0, Ls, hashInts(U.seed, 4), s, sr);
  else if (U.type === 'columns') {
    yield* columnUnit(ctx, out, x, U.d, y0, Ls, hashInts(U.seed, 5), s, sr, U.hk || 1);
    if (U.w > 70) yield* columnUnit(ctx, out, x + U.w * 0.32, U.d + 25 + 20 * a, y0, Ls, hashInts(U.seed, 6), s, sr, (U.hk || 1) * 0.8);
  } else if (U.type === 'chimney') {
    const n = U.w > 40 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const H = (U.hc || 50) * (0.8 + 0.4 * (k ? b : a)), Rb = H * 0.055, Rt = Rb * 0.7;
      yield* chimney(ctx, out, W, Ls, x + (k - (n - 1) / 2) * U.w * 0.6, y0, U.d + 10 + 12 * k, H, Rb, Rt, s, c < 0.75, k === 0 || f < 0.5, k + Math.floor(a * 8));
    }
  } else if (U.type === 'shed') yield* sawShed(ctx, out, x, U.d, U.w, 30 + 15 * a, 8 + 3 * b, y0, Ls, s, sr, hashInts(U.seed, 7));
  else if (U.type === 'silos') yield* silos(ctx, out, x, U.d, y0, Ls, s, sr, hashInts(U.seed, 8), a < 0.5 ? 1 : -1);
  else if (U.type === 'substation') yield* substation(ctx, out, x, U.d, U.w, y0, Ls, s, sr, hashInts(U.seed, 9));
  else if (U.type === 'flare') yield* flareStack(ctx, out, W, Ls, x, y0, U.d + 20, U.hc || 45, makeRng(hashInts(U.seed, 10)));
  else if (U.type === 'cooling') {
    const n = 2 + Math.floor(a * 2);
    for (let k = 0; k < n; k++) {
      const r = makeRng(hashInts(U.seed, 11, k));
      const H = 80 + 25 * r(), Rb = 32 + 6 * r(), sd = r(), plume = r() < 0.8;
      yield* coolingTower(ctx, out, W, Ls, x + (k - (n - 1) / 2) * 95, y0, U.d + 40 + (k % 2) * 60, H, Rb, plume, sd, 1, shellS(out, U.d, 1.1), k + 2);
    }
  } else if (U.type === 'gasholder') yield* gasholder(ctx, out, Ls, x, U.d + 40, 26 + 8 * a, 40 + 16 * b, 0.3 + 0.6 * c, f < 0.7, y0, steelR(out, U.d), s, 0);
}

// ---- Works along the line --------------------------------------------------------------------
// In stretches, works stand on made ground on the marsh between 60 and 290 m from the line, in
// front of the far bank's: a pipe rack running along the line at their front (its lamps chasing,
// its vents puffing in turn), and behind it a row of units with marsh between some of them: tank
// farms in their bunds, process columns with a flare, banded chimneys, sawtooth sheds, silos with
// their conveyor, a substation. Seen against the far bank's works they layer the skyline. One
// works per 1250 m cell or none (about half), 300 to 620 m long, so that open marsh still runs
// between them.
const NWCELL = 1250;
const NW_TYPES = ['tanks', 'columns', 'chimney', 'shed', 'silos', 'substation', 'tanks', 'columns', 'shed', 'flare'];
const NW_W = { tanks: [100, 170], columns: [50, 95], chimney: [24, 60], shed: [70, 130], silos: [40, 60], substation: [50, 90], flare: [16, 20] };
function nearWorksAt(W, i) {
  if (!W.nearWorks) W.nearWorks = new Map();
  let N = W.nearWorks.get(i);
  if (N !== undefined) return N;
  const r = makeRng(hashInts(W.ws, 800, i));
  N = null;
  const on = r(), len = 300 + 320 * r(), at = r(), rackD = 70 + 30 * r(), rackOn = r() < 0.85;
  if (on < 0.6) {
    const xa = (i + 0.06) * NWCELL + (NWCELL * 0.88 - len) * at, xb = xa + len;
    const units = [];
    let x = xa + 8 + 20 * r(), k = 0, flares = 0;
    while (k < 8) {
      let t = NW_TYPES[Math.floor(r() * NW_TYPES.length)];
      if (t === 'flare' && flares++) t = 'columns';            // one flare to a works
      const [w0, w1] = NW_W[t], w = w0 + (w1 - w0) * r();
      const d = rackD + 14 + (t === 'tanks' ? 20 : t === 'chimney' || t === 'flare' ? 60 : 8) + 90 * r();
      const skip = r() < 0.15;                    // now and then a stretch of marsh inside the works
      const gap = 10 + 30 * r();
      if (x + w > xb) break;
      if (!skip) units.push({ type: t, wx: x + w / 2, w, d: Math.min(d, t === 'tanks' ? 170 : 230), dep: 70 + 40 * r(), hc: t === 'flare' ? 38 + 14 * r() : 40 + 30 * r(), hk: 0.8 + 0.4 * r(), seed: hashInts(W.ws, 801, i, k) });
      x += w + gap; k++;
    }
    N = { i, xa, xb, rackD, rackOn, units, seed: hashInts(W.ws, 802, i) };
  }
  W.nearWorks.set(i, N);
  if (W.nearWorks.size > 200) W.nearWorks.delete(W.nearWorks.keys().next().value);
  return N;
}
// Is (wx, d) on a near works' made ground? (marsh tufts, scrub and birds keep off it)
function onWorks(W, wx, d) {
  const N = nearWorksAt(W, Math.floor(wx / NWCELL));
  return !!N && wx > N.xa - 6 && wx < N.xb + 6 && d > N.rackD - 8 && d < 292;
}
function* nearWorks(ctx, out, W, Ls) {
  const y0 = MARSH_Y + 0.15;
  for (const { i } of cellsAround(ctx, NWCELL, 700)) {
    const N = nearWorksAt(W, i);
    if (!N || !near(ctx, (N.xa + N.xb) / 2 - ctx.x0, (N.xb - N.xa) / 2 + 160)) continue;
    // the made ground: hard standing, a little paler than the marsh's dark
    if (near(ctx, (N.xa + N.xb) / 2 - ctx.x0, (N.xb - N.xa) / 2 + 4)) yield* pad(ctx, out, (N.xa + N.xb) / 2 - ctx.x0, N.rackD - 8, N.xb - N.xa + 12, 292 - N.rackD, y0 - 0.12, [0.22, 0.22, 0.21]);
    const dm = (N.rackD + 200) / 2, sr = steelR(out, N.rackD + 30);
    if (N.rackOn) yield* pipeRack(ctx, out, N.xa, N.xb, N.rackD, y0, Ls, N.seed, steelR(out, N.rackD), 40, W.wind);
    yield* lampRow(ctx, out, N.xa, N.xb, N.rackD - 6, y0, 7, 30, SODIUM, Ls, 815);
    for (const U of N.units) {
      if (!near(ctx, U.wx - ctx.x0, U.w / 2 + (U.type === 'chimney' || U.type === 'flare' ? 160 : 40))) continue;
      yield* plantUnit(ctx, out, W, Ls, U, y0, plantS(out, U.d + 20), steelR(out, U.d));
      // a pipe bridge from the rack back to the unit, at the rack's upper tier
      if (N.rackOn && U.type !== 'flare' && near(ctx, U.wx - ctx.x0, 4)) {
        const bx = U.wx - ctx.x0 - U.w * 0.3;
        for (const o of [-0.9, 0.9]) strut(out, bx + o, y0 + 7.4 + 0.25, -(N.rackD + 2.4), bx + o, y0 + 7.4 + 0.25, -U.d, 0.22, C.insul, Math.max(2, Math.round((U.d - N.rackD) / 3)), 1, KIND.BUILDING);
        for (let dd = N.rackD + 10; dd < U.d; dd += 10) strut(out, bx, y0, -dd, bx, y0 + 7.4, -dd, sr, C.steel, 2);
      }
    }
    // floodlight masts over it
    for (let wx = Math.ceil(N.xa / 110) * 110; wx < N.xb; wx += 110) floodMast(ctx, out, wx - ctx.x0 + 20, y0, dm + 40 * worldHash(ctx, 816, wx), 22, sr, Ls);
    if (out.due()) yield;
  }
}

// ---- Works filling the gaps on the far bank ----------------------------------------------------
// Between neighbouring set pieces (or in a cell with none) a smaller works: a tank farm, a pair of
// banded chimneys over a hall, two or three cooling towers, silos and a shed, a gasholder, a row of
// sawtooth sheds and a chimney, a process unit and a flare. About four gaps in five get one, set in
// the gap's middle and never more than its middle part, so the water and the far bank still open
// out between works.
const INFILL = ['tanks', 'chimneys', 'cooling', 'silos', 'gasholder', 'sheds', 'columns'];
function pieceHalf(P) {
  if (P.type === 'refinery') return (700 + 400 * P.u) / 2 + 60;
  if (P.type === 'port') return (700 + 400 * P.u) / 2 + 40;
  if (P.type === 'cooling') return 75 * Math.ceil((4 + Math.floor(makeRng(hashInts(P.seed, 1))() * 5)) / 2) + 70;
  if (P.type === 'gas') return 250;
  if (P.type === 'power') return 300;
  return 270;
}
function infillAt(W, i) {
  if (!W.infill) W.infill = new Map();
  let F = W.infill.get(i);
  if (F !== undefined) return F;
  const r = makeRng(hashInts(W.ws, 520, i));
  const on = r(), t = r(), dd = r(), ws = r(), at = r();
  const P0 = piece(W, i), P1 = piece(W, i + 1);
  // (an empty cell's own stretch belongs to the gap that starts in it, so two never overlap)
  const a = P0 ? P0.wx + pieceHalf(P0) : (i + 0.05) * PCELL, b = P1 ? P1.wx - pieceHalf(P1) : (i + 1.05) * PCELL;
  const gap = b - a;
  F = null;
  if (gap > 360 && on < 0.92) {
    const w = Math.min(gap - 140, 300 + 380 * ws), wx = a + 70 + w / 2 + (gap - 140 - w) * at;
    const cf = W.chF(wx);
    F = { i, type: INFILL[Math.floor(t * INFILL.length)], wx, w, d: Math.min(cf + 70 + 240 * dd, 9000), cf, seed: hashInts(W.ws, 521, i) };
  }
  W.infill.set(i, F);
  if (W.infill.size > 400) W.infill.delete(W.infill.keys().next().value);
  return F;
}
function* infill(ctx, out, W, Ls, F) {
  const y0 = LV + 0.9, x = F.wx - ctx.x0, s = shellS(out, F.d), sr = steelR(out, F.d), e = makeRng(hashInts(F.seed, 1));
  const a = e(), b = e(), c = e();
  yield* pad(ctx, out, x, F.d - 60, F.w + 60, 300, y0 - 0.1);
  yield* lampRow(ctx, out, F.wx - F.w / 2, F.wx + F.w / 2, F.d - 64, y0, 8, 36, SODIUM, Ls, 36);
  const U = (type, ox, w, dd, extra = {}) => ({ type, wx: F.wx + ox, w, d: F.d + dd, seed: hashInts(F.seed, 10, type.length, Math.round(ox)), ...extra });
  const list = [];
  const half = F.w / 2;
  if (F.type === 'tanks') { list.push(U('tanks', -half * 0.3, F.w * 0.7, 0, { dep: 150 })); list.push(U('columns', half * 0.65, 60, 40)); }
  else if (F.type === 'chimneys') { list.push(U('chimney', -half * 0.2, 60, 60, { hc: 120 + 50 * a })); list.push(U('shed', half * 0.45, F.w * 0.4, 10)); }
  else if (F.type === 'cooling') { list.push(U('cooling', 0, F.w, 0)); }
  else if (F.type === 'silos') { list.push(U('silos', -half * 0.4, 50, 20)); list.push(U('shed', half * 0.35, F.w * 0.45, 0)); list.push(U('tanks', half * 0.1, 120, 120, { dep: 100 })); }
  else if (F.type === 'gasholder') { list.push(U('gasholder', -half * 0.3, 80, 0)); list.push(U('tanks', half * 0.45, F.w * 0.4, 30, { dep: 120 })); }
  else if (F.type === 'sheds') { list.push(U('shed', -half * 0.45, F.w * 0.45, 0)); list.push(U('shed', half * 0.3, F.w * 0.35, 30)); list.push(U('chimney', half * 0.85, 30, 50, { hc: 70 + 40 * b })); }
  else { list.push(U('columns', -half * 0.3, 90, 20, { hk: 1.4 })); list.push(U('flare', half * 0.6, 20, 80, { hc: 80 + 30 * c })); list.push(U('tanks', half * 0.25, F.w * 0.4, 140, { dep: 110 })); }
  for (const u of list) {
    if (!near(ctx, u.wx - ctx.x0, u.w / 2 + 400)) continue;
    yield* plantUnit(ctx, out, W, Ls, u, y0, s, sr);
  }
  if (F.type !== 'cooling' && F.type !== 'gasholder') yield* pipeRack(ctx, out, F.wx - half, F.wx + half, F.d - 30, y0, Ls, hashInts(F.seed, 2), sr, 60, W.wind);
}

// ---------------------------------------------------------------------------------------------
// Things in the water and on the far bank (any band)
// ---------------------------------------------------------------------------------------------
// Ships under way in the channel: a coaster, a feeder, a tug; nav lights.
const SCELL = 950;
function* shipsUnderWay(ctx, out, W, Ls, dLo, dHi) {
  const m = mirrorOut(out);
  for (const { i } of cellsAround(ctx, SCELL, 160)) {
    const r = worldRng(ctx, 610, i);
    if (r() > 0.36) continue;
    const wx = (i + 0.5) * SCELL + (r() - 0.5) * 300, cn = W.chN(wx), cw = W.chW(wx);
    const d = cn + cw * (0.25 + 0.5 * r());
    if (d < dLo || d >= dHi) continue;
    const t = r(), type = t < 0.45 ? 'coaster' : t < 0.8 ? 'box' : 'tanker';
    const len = type === 'coaster' ? 70 + 30 * r() : type === 'box' ? 150 + 60 * r() : 180 + 50 * r();
    yield* ship(ctx, m, wx - ctx.x0, d, type, Ls, hashInts(worldSeed(ctx), 611, i), len);
  }
}
// Channel buoys along both edges of the channel: a small dark can or cone with a light that
// blinks (a light: it twinkles by itself), red on one side, green on the other.
function* buoys(ctx, out, W, Ls, dLo, dHi) {
  if (!Ls.on) return;
  const m = mirrorOut(out);
  const logic = (ctx.dials.logic || 0) > 0.1;
  for (const { i } of cellsAround(ctx, 420, 0)) {
    const r = worldRng(ctx, 620, i);
    for (const side of [0, 1]) {
      if (r() > 0.7) continue;
      const wx = (i + r()) * 420, d = side ? W.chF(wx) - 60 : W.chN(wx) + 50;
      if (d < dLo || d >= dHi || d > 6000) continue;
      const x = wx - ctx.x0;
      if (x < 0 || x >= ctx.length) continue;
      const k = Math.max(1, d / 900);
      m(x, LV + 1.2 * k, -d, 0.9 * k, 1.3 * k, 0.9 * k, 0.1, 0.1, 0.1, 1, 0, 0, 0, 1, KIND.OTHER, STILL);
      const c = logic ? SURREAL_FLAME[((i % 4) + 4) % 4] : side ? GREEN : RED;
      glowPoint(m, x, LV + 3 * k, d, c, lampR(d) * 1.1, 0.2);
    }
    if (out.due()) yield;
  }
}
// The far bank's road: sodium lamps every 45 m along x in long stretches, mirrored in the channel
// (CHASE), and a scatter of lone lights (a farm, a sluice, a works gate) further back.
function* farBankLights(ctx, out, W, Ls, dLo, dHi) {
  if (!Ls.on) return;
  const m = mirrorOut(out);
  const step = 45;
  for (let wx = Math.ceil(ctx.x0 / step) * step; wx < ctx.x0 + ctx.length; wx += step) {
    if (noise1(wx / 2600, W.ws + 40) < 0.45) continue;
    const d = W.chF(wx) + 70 + 30 * noise1(wx / 900, W.ws + 41);
    if (d < dLo || d >= dHi) continue;
    if (worldHash(ctx, 630, wx) < 0.1) continue;
    glowPoint(m, wx - ctx.x0, LV + 9, d, SODIUM, lampR(d), 0.16, MOVE.CHASE);
    if (out.due()) yield;
  }
  for (const { i } of cellsAround(ctx, 300, 0)) {
    const r = worldRng(ctx, 631, i);
    if (r() > 0.35) continue;
    const wx = (i + r()) * 300, d = W.chF(wx) + 150 + 1500 * r();
    if (d < dLo || d >= dHi) continue;
    const x = wx - ctx.x0;
    if (x < 0 || x >= ctx.length) continue;
    glowPoint(m, x, LV + 4 + 6 * r(), d, r() < 0.7 ? SODIUM : WARMW, lampR(d), 0.14);
  }
}
// Separate far-bank tree crowns and scrub in small clumps, each a grove group by kind (two apart)
// from its world cell, so neighbours answer in turn; mirrored.
function* farBankTrees(ctx, out, W, dLo, dHi) {
  const m = mirrorOut(out);
  for (const { i } of cellsAround(ctx, 60, 0)) {
    const r = worldRng(ctx, 640, i);
    if (noise1(i * 60 / 1400, W.ws + 42) < 0.3 || r() > 0.75) continue;
    const wx = (i + r()) * 60, d = W.chF(wx) + 40 + 300 * r();
    if (d < dLo || d >= dHi) continue;
    const x = wx - ctx.x0;
    if (x < 0 || x >= ctx.length) continue;
    const kind = r() < 0.5 ? 0 : 1, g = kind + (worldHash(ctx, 641, i) < 0.5 ? 0 : 2);
    const H = 8 + 8 * r(), R = H * 0.4, y = LV + 0.9;
    const c = kind ? [0.14, 0.17, 0.1] : [0.18, 0.18, 0.12];
    const sr = Math.max(R * 0.5, 0.0012 * d);
    m(x, y + H * 0.35, -d, sr * 0.3, H * 0.3, sr * 0.3, 0.1, 0.09, 0.08, 1, 0, 0, 0, 1, KIND.TREE, grove(g));
    m(x, y + H - R, -d, R, R * 0.85, R, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.TREE, grove(g));
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// Pylons marching across the marsh: lines parallel to the track in long stretches, lattice towers
// every 330 m with three cross-arms and six sagging conductors.
// ---------------------------------------------------------------------------------------------
const PYCELL = 5200, PYSPAN = 330;
function pylonLine(ctx, i) {
  const r = worldRng(ctx, 650, i);
  if (r() > 0.6) return null;
  return { a: i * PYCELL + 300 * r(), b: (i + 1) * PYCELL - 300 * r(), d: r() < 0.5 ? 130 + 130 * r() : 380 + 500 * r(), H: 44 + 8 * r() };
}
function* pylons(ctx, out, W, dLo, dHi) {
  const m = mirrorOut(out);
  for (const { i } of cellsAround(ctx, PYCELL, PYSPAN)) {
    const PL = pylonLine(ctx, i);
    if (!PL || PL.d < dLo || PL.d >= dHi) continue;
    const d = PL.d, H = PL.H, sr = steelR(out, d) * 0.9, y0 = MARSH_Y - 0.2;
    const first = Math.ceil(PL.a / PYSPAN), last = Math.floor(PL.b / PYSPAN);
    const arms = [[H * 0.62, 7], [H * 0.78, 9], [H * 0.93, 7]];
    for (let k = first; k <= last; k++) {
      const x = k * PYSPAN - ctx.x0;
      if (!near(ctx, x, 12)) continue;
      // four legs closing in, bracing on the faces, cross-arms
      const B = 5, Tp = 1.3;
      for (const sx of [-1, 1]) for (const sd of [-1, 1]) strut(m, x + sx * B, y0, -(d + sd * B), x + sx * Tp, y0 + H, -(d + sd * Tp), sr, C.steel, 6);
      for (let l = 0; l < 5; l++) {
        const f0 = l / 5, f1 = (l + 1) / 5, w0 = lerp(B, Tp, f0), w1 = lerp(B, Tp, f1);
        strut(m, x - w0, y0 + H * f0, -(d - w0), x + w1, y0 + H * f1, -(d - w1), sr * 0.6, C.steel, 3);
        strut(m, x + w0, y0 + H * f0, -(d - w0), x - w1, y0 + H * f1, -(d - w1), sr * 0.6, C.steel, 3);
      }
      for (const [ay, aw] of arms) strut(m, x, y0 + ay, -(d - aw), x, y0 + ay, -(d + aw), sr, C.steel, 3);
      if (out.due()) yield;
    }
    // conductors from each arm tip to the next pylon's, sagging
    const wr = Math.max(0.03, 0.00035 * d);
    for (const [ay, aw] of arms) for (const sd of [-1, 1]) {
      const wd = d + sd * aw, wy = y0 + ay - 2;
      for (let k = first; k < last; k++) {
        const xa = k * PYSPAN - ctx.x0, xb = xa + PYSPAN;
        if (xb < 0 || xa > ctx.length) continue;
        const nseg = Math.max(8, Math.round(PYSPAN / Math.max(2, wr * 30)));
        for (let s2 = 0; s2 < nseg; s2++) {
          const u0 = s2 / nseg, u1 = (s2 + 1) / nseg, sag = 7;
          strut(out, xa + u0 * PYSPAN, wy - sag * 4 * u0 * (1 - u0), -wd, xa + u1 * PYSPAN, wy - sag * 4 * u1 * (1 - u1), -wd, wr, [0.1, 0.1, 0.1], 1, 0.9, KIND.WIRE);
        }
        if (out.due()) yield;
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------
// The near marsh: tufts that sway, scrub in grove groups, birds on the mud, the hulk, the crossing
// ---------------------------------------------------------------------------------------------
// Cord grass and sea purslane tufts over the marsh, and reeds by the creeks (SWAY).
function* marshTufts(ctx, out, W, dLo, dHi, n) {
  const rng = ctx.rng;
  for (let i = 0; i < n; i++) {
    const d = dLo + Math.pow(rng(), 1.6) * (dHi - dLo), x = rng() * ctx.length, wx = ctx.x0 + x;
    surface(W, wx, d);
    if ((S.t !== T.MARSH && S.t !== T.BANKMUD) || (d > 50 && onWorks(W, wx, d))) continue;
    const h = (0.5 + 0.7 * rng()) * Math.max(1, d / 60), w = h * (0.5 + 0.5 * rng());
    // sea lavender in flower, in patches: each patch one of eight chorus groups (by its world
    // cell), so across the marsh a few patches answer each beat while the grass sways round them
    const lav = noise2(wx / 34, d / 30, W.ws + 51);
    if (lav > 0.73 && S.t === T.MARSH) {
      const g = hashInts(W.ws, 52, Math.floor(wx / 26), Math.floor(d / 22)) & 7;
      const c = jitter(LAVENDER[g & 3], rng, 0.12), hh = h * 0.55;
      out(x, MARSH_Y + hh * 0.6, -d, w * 0.8, hh * 0.45, w * 0.5, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER, chorus(g));
      if (out.due()) yield;
      continue;
    }
    const c = jitter(S.k > 0.5 ? C.reed : C.grassTuft, rng, 0.18);
    swayBlob(out, x, MARSH_Y + h * 0.5, -d, w, h * 0.5, c, MARSH_Y);
    if (out.due()) yield;
  }
}
// Scrub (hawthorn, blackthorn) in clumps on the higher marsh: blob crowns, each a grove group.
function* scrub(ctx, out, W, dLo, dHi) {
  for (const { i } of cellsAround(ctx, 16, 0)) {
    if (noise1(i * 16 / 900, W.ws + 50) < 0.3) continue;
    const r = worldRng(ctx, 660, i);
    if (r() > 0.7) continue;
    const wx = (i + r()) * 16, d = dLo + (dHi - dLo) * Math.pow(r(), 1.3);
    const x = wx - ctx.x0;
    if (x < 0 || x >= ctx.length) continue;
    surface(W, wx, d);
    if (S.t !== T.MARSH || onWorks(W, wx, d)) continue;
    const kind = r() < 0.5 ? 0 : 1, g = kind + (worldHash(ctx, 661, i) < 0.5 ? 0 : 2);
    const H = 2.5 + 3 * r(), w = H * (0.9 + 0.6 * r());
    const col = kind ? [0.15, 0.19, 0.11] : [0.2, 0.2, 0.13];
    const tree = r() < 0.15;
    const o = withMove(out, grove(g));
    if (tree) {
      // a lone wind-bent thorn tree, leaning away from the sea
      // (the trunk forks into two limbs, and the crown is three flat shelves stepped downwind,
      // as the wind prunes a thorn: it was one round cloud on a stick)
      const tr = Math.max(0.12, 0.002 * d), bark = [0.12, 0.1, 0.08];
      strut(o, x, MARSH_Y, -d, x - 0.8, MARSH_Y + H * 0.8, -d, tr, bark, 2, 1, KIND.TREE);
      strut(o, x - 0.8, MARSH_Y + H * 0.8, -d, x - 2.6, MARSH_Y + H * 1.35, -d, tr * 0.75, bark, 2, 1, KIND.TREE);
      strut(o, x - 0.8, MARSH_Y + H * 0.8, -d, x - 0.6, MARSH_Y + H * 1.45, -(d + 0.5), tr * 0.7, bark, 2, 1, KIND.TREE);
      yield* blobQuick(ctx, o, r, x - 0.9, MARSH_Y + H * 1.62, d, w * 0.5, H * 0.24, w * 0.45, col);
      yield* blobQuick(ctx, o, r, x - 2.9, MARSH_Y + H * 1.46, d, w * 0.55, H * 0.2, w * 0.45, col);
      yield* blobQuick(ctx, o, r, x - 4.6, MARSH_Y + H * 1.22, d + 0.4, w * 0.4, H * 0.16, w * 0.4, mul3(col, 0.9));
    } else yield* blobQuick(ctx, o, r, x, MARSH_Y + H * 0.45, d, w * 0.5, H * 0.5, w * 0.4, col);
  }
}
function* blobQuick(ctx, out, r, x, y, d, rx, ry, rz, col) {
  // (where the count is capped the leaf splats grow to keep the crown covered: at 60 m a thorn's
  // crown was ninety specks standing clear of its dark heart, a cloud of bubbles against the sky)
  const s = Math.max(0.12, detail(out, d, 1.5), Math.sqrt(rx * ry / 22));
  const n = clamp(Math.round(rx * ry * 5 / (s * s)), 4, 90);
  out(x, y, -d, rx * 0.6, ry * 0.6, rz * 0.6, col[0] * 0.6, col[1] * 0.6, col[2] * 0.6, 1, 0, 0, 0, 1, KIND.TREE);
  for (let k = 0; k < n; k++) {
    let ux = r() * 2 - 1, uy = r() * 2 - 1, uz = r() * 2 - 1;
    const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
    if (uz < -0.3) uz = -uz;
    const k2 = 0.7 + 0.25 * uy + 0.15 * ux;
    out(x + ux * rx * 0.9, y + uy * ry * 0.9, -(d - uz * rz * 0.9), s, s * 0.85, s, col[0] * k2, col[1] * k2, col[2] * k2, 0.95, 0, 0, 0, 1, KIND.TREE);
  }
  if (out.due()) yield;
}
// Waders on the wet mud (curlew, redshank, oystercatcher), drawn twice life size, in loose groups,
// and geese grazing the marsh in flocks: all FLASH (they brighten on the beat, never swell).
function* birds(ctx, out, W, Ls, dLo, dHi) {
  const m = mirrorOut(withMove(out, MOVE.FLASH));
  for (const { i } of cellsAround(ctx, 70, 0)) {
    const r = worldRng(ctx, 670, i);
    if (r() > 0.55) continue;
    const cx = (i + r()) * 70, cd = dLo + (dHi - dLo) * Math.pow(r(), 1.2);
    const geese = r() < 0.3, n = geese ? 6 + Math.floor(r() * 12) : 3 + Math.floor(r() * 9);
    for (let k = 0; k < n; k++) {
      const wx = cx + (r() - 0.5) * (geese ? 30 : 22), d = cd + (r() - 0.5) * 14, x = wx - ctx.x0;
      if (x < 0 || x >= ctx.length) { r(); r(); continue; }
      surface(W, wx, d);
      // (waders wade: in the runnels and pools they stand dark against the sky in the water)
      const ok = (geese ? S.t === T.MARSH : (S.t === T.WET || S.t === T.BANKMUD || S.t === T.RUNNEL || S.t === T.POOL || S.t === T.CREEK)) && !onWorks(W, wx, d);
      if (!ok) { r(); r(); continue; }
      const y = S.y, dir = r() < 0.5 ? 1 : -1, peck = r() < 0.4;
      if (geese) {
        // a brent/greylag: dark body, pale stern, black neck
        const B = 1.15;
        // (the body was one ball 2.5 m long and 1.4 m tall: now a low back over a paler flank)
        m(x + dir * 0.05 * B, y + 0.78 * B, -d, 0.38 * B, 0.19 * B, 0.2 * B, 0.2, 0.19, 0.18, 1, 0, 0, 0, 1, KIND.OTHER);
        m(x - dir * 0.05 * B, y + 0.68 * B, -d + 0.08 * B, 0.3 * B, 0.08 * B, 0.12 * B, 0.36, 0.34, 0.31, 1, 0, 0, 0, 1, KIND.OTHER);
        m(x - dir * 0.45 * B, y + 0.72 * B, -d, 0.16 * B, 0.15 * B, 0.2 * B, 0.6, 0.58, 0.55, 1, 0, 0, 0, 1, KIND.OTHER);
        const hx = x + dir * (peck ? 0.6 : 0.5) * B, hy = y + (peck ? 0.35 : 1.35) * B;
        strut(m, x + dir * 0.45 * B, y + 0.85 * B, -d, hx, hy, -d, 0.08 * B, [0.06, 0.06, 0.06], 2, 1, KIND.OTHER);
        m(hx + dir * 0.06, hy, -d, 0.12 * B, 0.08 * B, 0.08 * B, 0.06, 0.06, 0.06, 1, 0, 0, 0, 1, KIND.OTHER);
      } else {
        // a wader on stilts: grey-brown body, pale underside, a long bill
        const B = 0.95, legH = 0.5 * B;
        for (const o of [-0.05, 0.05]) strut(m, x + o, y, -d, x + o * 0.5, y + legH, -d, 0.025 * Math.max(1, d / 80), [0.3, 0.2, 0.12], 1, 1, KIND.OTHER);
        // (a breast and a tapering rear: one ball 1.3 m long, before, on legs half a metre long)
        m(x + dir * 0.04 * B, y + legH + 0.2 * B, -d, 0.2 * B, 0.12 * B, 0.11 * B, 0.36, 0.31, 0.25, 1, 0, 0, 0, 1, KIND.OTHER);
        m(x - dir * 0.2 * B, y + legH + 0.2 * B, -d, 0.14 * B, 0.06 * B, 0.07 * B, 0.3, 0.26, 0.21, 1, 0, 0, 0, 1, KIND.OTHER);
        const hx = x + dir * 0.32 * B, hy = y + legH + (peck ? 0.05 : 0.38) * B;
        m(hx, hy, -d, 0.1 * B, 0.09 * B, 0.09 * B, 0.33, 0.28, 0.23, 1, 0, 0, 0, 1, KIND.OTHER);
        strut(m, hx, hy, -d, hx + dir * 0.3 * B, hy - (peck ? 0.2 : 0.1) * B, -d, 0.025 * Math.max(1, d / 80), [0.15, 0.12, 0.1], 1, 1, KIND.OTHER);
      }
    }
    if (out.due()) yield;
  }
}
// Geese on the wing: skeins of brent geese coming in over the marsh to roost, a V of five or
// seven, dark against the afterglow (most fly above the eye's level, so the sky is behind
// them), wings beating without a break (kit FLIGHT.STEADY: a wave runs down the skein). One skein
// to one flight cell, all of it within 10 m of the cell's middle and within 90 m of the line, as
// the flight class needs. Drawn 2.3 times life size, as the geese on the ground are drawn large.
// They are not mirrored: an image in the water would be left behind where the bird was drawn.
// (The estuary's birds all stood on the mud; nothing flew.)
const SKEIN_CELL = 950;
// A brent on the wing (k 2: span 4.8 m as drawn, as before): a slim dark body with the black neck
// stretched out ahead and the white stern behind, long pointed wings drawn up. (It was a body splat
// as long as a wing, 0.84 m sigma, under two thick round wings.)
function flyingBrent(out, x, y, z, dir, k) {
  flier(out, x, y, z, dir, { ...BRENT_FLY, span: 2.4 * k, len: 1.26 * k }, FLIGHT.STEADY);
}
const BRENT_FLY = { chord: 0.28, sweep: 0.16, tail: 'short', pose: 'up', up: 0.6, neck: 'long', body: [0.2, 0.19, 0.18], neckC: [0.05, 0.05, 0.05], head: [0.05, 0.05, 0.05], bill: [0.04, 0.04, 0.04], billL: 0.05, tailC: [0.62, 0.6, 0.56], wing: [0.2, 0.19, 0.18], hand: [0.12, 0.11, 0.11], tip: [0.06, 0.06, 0.06] };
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
function* skeins(ctx, out, W, dLo, dHi) {
  for (const { i } of cellsAround(ctx, SKEIN_CELL, 40)) {
    const r = worldRng(ctx, 675, i);
    if (r() > 0.65) continue;
    let fc = flightCell((i + 0.2 + 0.6 * r()) * SKEIN_CELL);
    if (fc.dir < 0 && r() < 0.7) fc = flightCell(fc.wx + FLY_CELL);      // most fly the train's way, and stay in the window for seconds
    const d = 46 + 30 * r(), y = r() < 0.25 ? 0.5 + 2 * r() : 6 + 15 * r(), n = 5 + 2 * Math.floor(r() * 2), k = 2;
    if (d < dLo || d >= dHi) continue;
    for (let m = 0; m < n; m++) {
      // the V: the leader ahead, one arm trailing back toward the line and lower, one away from
      // it and higher, each bird a clear length behind the one ahead (at 2.1 m a rank the bodies
      // ran together into one dark bar with a comb of wings on it)
      const arm = m === 0 ? 0 : (m % 2 ? 1 : -1), rank = Math.ceil(m / 2);
      const bx = fc.wx + fc.dir * (5.5 - rank * 3.6 - (arm > 0 ? 1.5 : 0)) - ctx.x0, by = y + arm * rank * 0.75 + (r() - 0.5) * 0.3, bd = d + arm * rank * 2.4;
      if (bx < 0 || bx >= ctx.length) continue;
      flyingBrent(out, bx, by, -bd, fc.dir, k);
    }
    if (out.due()) yield;
  }
}
// A wrecked hulk on the mud: a keel, rows of ribs curving up out of the mud, a stub of stern post;
// black timber, mirrored in the wet round it.
function* hulks(ctx, out, W, dLo, dHi) {
  const m = mirrorOut(withMove(out, STILL));
  for (const { i } of cellsAround(ctx, 2600, 30)) {
    const r = worldRng(ctx, 680, i);
    if (r() > 0.5) continue;
    const wx = (i + 0.2 + 0.6 * r()) * 2600, me = W.marsh(wx), d = clamp(me + 25 + 60 * r(), dLo + 5, dHi - 5);
    if (d < me) continue;
    const x = wx - ctx.x0, len = 22 + 10 * r(), beam = 6, y = LV + 0.05;
    if (!near(ctx, x, len) || onWorks(W, wx, d)) continue;
    const rr = Math.max(0.12, 0.0018 * d), yaw = (r() - 0.5) * 0.6;
    const ca = Math.cos(yaw), sa = Math.sin(yaw);
    const P = (lx, ld) => [x + lx * ca - ld * sa, d + lx * sa + ld * ca];
    const [ax, ad] = P(-len / 2, 0), [bx, bd] = P(len / 2, 0);
    strut(m, ax, y + 0.2, -ad, bx, y + 0.3, -bd, rr * 1.4, C.wood, 6, 1, KIND.OTHER);
    const nr = Math.round(len / 1.6);
    for (let k = 0; k < nr; k++) {
      const f = (k + 0.5) / nr, lx = (f - 0.5) * len, half = beam * 0.5 * Math.sin(Math.PI * (0.1 + 0.8 * f));
      const broken = r();
      for (const sd of [-1, 1]) {
        if (broken < 0.2 && sd > 0) continue;
        const hh = (1.6 + 1.6 * r()) * (broken < 0.35 ? 0.5 : 1);
        const [px, pd] = P(lx, sd * half * 0.4), [qx, qd] = P(lx, sd * half), [tx, td] = P(lx, sd * half * 1.05);
        strut(m, px, y + 0.2, -pd, qx, y + hh * 0.55, -qd, rr, C.wood, 2, 1, KIND.OTHER);
        strut(m, qx, y + hh * 0.55, -qd, tx, y + hh, -td, rr * 0.85, C.wood, 2, 1, KIND.OTHER);
      }
    }
    const [sx, sd2] = P(len / 2, 0);
    strut(m, sx, y, -sd2, sx + 0.6, y + 4.5, -sd2, rr * 1.5, C.wood, 3, 1, KIND.OTHER);
    if (out.due()) yield;
  }
}
// The level crossing and what stands by it: a lane running out from the line across the marsh to
// a lonely pub or a short terrace of houses, with lit windows, a lamp, and scrub round them.
const XCELL = 4600;
function crossingAt(ctx, i) {
  const r = worldRng(ctx, 690, i);
  if (r() > 0.55) return null;
  return { wx: (i + 0.25 + 0.5 * r()) * XCELL, pub: r() < 0.5, d: 55 + 40 * r(), side: r() < 0.5 ? -1 : 1, n: 4 + Math.floor(r() * 4), seed: hashInts(worldSeed(ctx), 691, i) };
}
function* settlement(ctx, out, W, Ls) {
  for (const { i } of cellsAround(ctx, XCELL, 120)) {
    const X = crossingAt(ctx, i);
    if (!X) continue;
    const lx = X.wx - ctx.x0;
    if (!near(ctx, lx, 120)) continue;
    // the lane: a pale strip from the line out to the houses, on a low causeway
    for (let d = 30; d < X.d + 20; d += 1.6) {
      const x = lx + (d - 30) * 0.05;
      if (x > -3 && x < ctx.length + 3) out(x, MARSH_Y + 0.25, -d, 2.6, 0.08, 1.0, 0.3, 0.29, 0.27, 1, 0, 0, 0, 1, KIND.GROUND);
    }
    const hx = lx + X.side * 22, bw = X.pub ? 14 : 5.2;
    const count = X.pub ? 1 : X.n;
    for (let k = 0; k < count; k++) {
      const x = hx + X.side * k * bw, r = makeRng(hashInts(X.seed, 1, k));
      if (!near(ctx, x, bw)) continue;
      const wall = X.pub ? [0.5, 0.46, 0.4] : [0.36, 0.24, 0.18];
      yield* house(ctx, withMove(out, STILL), x, X.d, { w: bw, depth: X.pub ? 9 : 8, h: X.pub ? 6.5 : 6, wall, roof: [0.16, 0.15, 0.16], rng: r, y: MARSH_Y + 0.1, chimney: true, windows: true, windowColor: [0.05, 0.05, 0.06] });
      if (Ls.on) {
        // lit windows, warm: not all of them
        const rows = 2, cols = Math.max(1, Math.floor(bw / 2.6));
        for (let a = 0; a < rows; a++) for (let b = 0; b < cols; b++) {
          if (r() > (X.pub ? 0.8 : 0.5)) continue;
          // (two panes, each a narrow upright splat: one round splat a window wide read as a lamp)
          const wx0 = x - bw / 2 + (b + 0.5) * bw / cols, wy = MARSH_Y + 0.1 + 1.75 + a * 2.7, wd = X.d - (X.pub ? 4.5 : 4) - 0.1;
          for (const o of [-0.22, 0.22]) L(out, wx0 + o, wy, wd, 0.13, 0.32, 0.04, WINDOW, 0.85);
          L(out, wx0, wy, wd + 0.05, 0.6, 0.6, 0.05, WINDOW, 0.08);
        }
      }
    }
    if (Ls.on) {
      if (X.pub) {
        glowPoint(out, hx - X.side * 8, MARSH_Y + 3.5, X.d - 5, WARMW, 0.12, 0.25); L(out, hx, MARSH_Y + 0.4, X.d - 9, 9, 0.05, 4, WINDOW, 0.08);
        // what makes it a pub: the door standing open on the light, a lamp over it, and the sign
        // hanging from a bracket at the corner (a painted board, lit by its own small lamp),
        // swinging a little (MOVE.FLAG)
        const fd = X.d - 4.5 - 0.12, y0 = MARSH_Y + 0.1;
        for (const oy of [0.55, 1.45]) L(out, hx, y0 + oy, fd, 0.5, 0.5, 0.05, WARMW, 0.9);
        glowPoint(out, hx, y0 + 2.6, fd - 0.3, WARMW, 0.1, 0.22);
        L(out, hx, y0 + 0.15, fd - 2, 2.2, 0.04, 1.6, WARMW, 0.16);
        const sx = hx - X.side * 7.6, sy = y0 + 4.6;
        strut(out, sx, sy + 0.75, -(fd + 0.1), sx, sy + 0.75, -(fd - 1.6), 0.05, C.steel, 1);
        for (const [ox, oy, cc] of [[-0.28, 0.25, [1.0, 0.8, 0.45]], [0.28, 0.25, [1.0, 0.8, 0.45]], [-0.28, -0.25, [1.0, 0.36, 0.2]], [0.28, -0.25, [1.0, 0.36, 0.2]]]) L(out, sx + ox, sy + oy, fd - 1.3, 0.3, 0.27, 0.04, cc, 0.8, MOVE.FLAG);
        glowPoint(out, sx, sy + 0.95, fd - 1.5, WARMW, 0.06, 0.2);
      }
      // a lamp on a post at the lane's end
      strut(out, lx + 2, MARSH_Y, -(X.d - 6), lx + 2, MARSH_Y + 6, -(X.d - 6), 0.08, C.steel, 2);
      glowPoint(out, lx + 2, MARSH_Y + 6, X.d - 6, SODIUM, 0.14, 0.25, MOVE.CHASE);
      L(out, lx + 2, MARSH_Y + 0.35, X.d - 6, 6, 0.04, 5, SODIUM, 0.08, MOVE.CHASE);
    }
    // scrub round them, in grove groups
    for (let k = 0; k < 7; k++) {
      const r = makeRng(hashInts(X.seed, 2, k));
      const x = hx + X.side * (r() * (X.pub ? 30 : count * bw + 10)) - X.side * 6, d = X.d + 8 + r() * 14;
      const g = (k & 1) + (worldHash(ctx, 692, i, k) < 0.5 ? 0 : 2);
      if (x > 0 && x < ctx.length) yield* blobQuick(ctx, withMove(out, grove(g)), r, x, MARSH_Y + 1.6, d, 2.4 + r(), 1.8 + r(), 1.8, [0.15, 0.18, 0.11]);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// The bands
// ---------------------------------------------------------------------------------------------
function* trackside(ctx, emit) {
  const out = makeOut(ctx, emit);
  const W = world(ctx), Ls = lightState(ctx), rng = ctx.rng;
  yield* overheadLine(ctx, out, ctx.beatMetres);
  // the cable trough: a pale concrete line beside the ballast
  for (let x = 0.4; x < ctx.length; x += 0.8) out(x, -0.35, -3.3, 0.45, 0.12, 0.2, 0.36, 0.36, 0.35, 1, 0, 0, 0, 1, KIND.GROUND);
  yield* fence(ctx, out, 9.2, { height: 1.2, postColor: [0.2, 0.18, 0.15], wireColor: [0.24, 0.24, 0.24] });
  // the level crossing, where there is one: the road across the line, barrier posts with red lamps
  for (const { i } of cellsAround(ctx, XCELL, 30)) {
    const X = crossingAt(ctx, i);
    if (!X) continue;
    const lx = X.wx - ctx.x0;
    if (!near(ctx, lx, 8)) continue;
    for (let d = 3; d < 30; d += 0.9) for (let k = -1; k <= 1; k++) {
      const x = lx + k * 1.6 + (d - 3) * 0.05;
      if (x >= 0 && x < ctx.length) out(x, d < 8 ? -0.25 - (d - 3) * 0.3 : MARSH_Y + 0.25, -d, 1.0, 0.1, 0.6, 0.3, 0.29, 0.27, 1, 0, 0, 0, 1, KIND.GROUND);
    }
    for (const o of [-3.6, 3.6]) {
      strut(out, lx + o, -0.4, -5.5, lx + o, 2.2, -5.5, 0.07, [0.7, 0.7, 0.7], 2, 1, KIND.MAST);
      strut(out, lx + o, 1.1, -5.5, lx + o * 0.1, 1.1, -5.5, 0.05, [0.7, 0.2, 0.2], 3, 1, KIND.MAST);
      if (Ls.on) glowPoint(out, lx + o, 1.9, 5.4, RED, 0.08, 0.3);
    }
  }
  // reeds along the ditch beyond the fence (SWAY)
  const nReed = Math.round(1300 * out.density);
  for (let k = 0; k < nReed; k++) {
    const x = rng() * ctx.length, d = 10.5 + rng() * 5 + (rng() < 0.3 ? rng() * 12 : 0);
    if (noise1((ctx.x0 + x) / 60, W.ws + 60) < 0.62) continue;
    const h = 0.7 + 0.8 * rng(), lean = (rng() - 0.5) * 0.4;
    swayStrut(out, x, MARSH_Y - 0.2, -d, x + lean, MARSH_Y + h, -d, 0.025, jitter(C.reed, rng, 0.15), 2, MARSH_Y - 0.2);
    if (rng() < 0.6) swayBlob(out, x + lean, MARSH_Y + h + 0.12, -d, 0.05, 0.16, C.reedHead, MARSH_Y - 0.2);
    if (out.due()) yield;
  }
  yield* marshTufts(ctx, out, W, 15, 30, Math.round(1500 * out.density));
  // the ground: ballast shoulder, the bank's grass, the ditch (water), then marsh and creeks
  const n = out.left();
  for (let i = 0; i < n; i++) {
    const d = 2.6 + Math.pow((i + rng()) / n, 1.25) * 27.4, x = rng() * ctx.length, wx = ctx.x0 + x;
    const r = clamp(0.12 + d * 0.03, 0.12, 1.4);
    let c, y, o = 1, fl = 0.12;
    if (d < 3.6) { c = jitter(C.ballast, rng, 0.15); y = groundY(ctx, x, d); }
    else if (d < 8.6) { c = jitter(C.bank, rng, 0.2); y = groundY(ctx, x, d); }
    else if (d > 10.6 && d < 13.4) { c = C.water; y = LV + 0.15; o = 0.32; fl = 0.02; }
    else if (d >= 8.6 && d <= 10.6 || (d >= 13.4 && d < 14.4)) { c = jitter(C.mudBank, rng, 0.15); y = MARSH_Y - 0.15; }
    else {
      surface(W, wx, d);
      y = S.y;
      if (isWater(S.t)) { c = C.water; o = 0.3; fl = 0.02; }
      else if (S.t === T.BANKMUD) c = jitter(C.mudBank, rng, 0.15);
      else c = jitter(mix3(C.marsh, C.marshStraw, smooth(0.45, 0.8, S.k)), rng, 0.15);
    }
    out(x, y, -d, r, r * fl, r * 0.8, c[0], c[1], c[2], o, 0, 0, 0, 1, KIND.GROUND);
    if (out.due()) yield;
  }
}

function* nearBand(ctx, emit) {
  const out = makeOut(ctx, emit);
  const W = world(ctx), Ls = lightState(ctx);
  out.limit = ctx.count * 0.45;
  yield* settlement(ctx, out, W, Ls);
  yield* pylons(ctx, out, W, 30, 300);
  out.limit = ctx.count * 0.6;
  yield* nearWorks(ctx, out, W, Ls);
  // (what follows, the hulk, the birds, the scrub and the tufts, keeps about a tenth of the band
  // whatever the works took, and the ground fill the rest)
  out.limit = Math.min(ctx.count * 0.7, Math.max(out.n + ctx.count * 0.12, ctx.count * 0.45));
  yield* hulks(ctx, out, W, 30, 300);
  yield* birds(ctx, out, W, Ls, 34, 150);
  yield* skeins(ctx, out, W, 34, 110);
  yield* scrub(ctx, out, W, 32, 260);
  yield* marshTufts(ctx, out, W, 30, 300, Math.round(5000 * out.density));
  out.limit = Infinity;
  yield* ground(ctx, out, W, Ls, { dNear: 30, dFar: 300, power: 1.5, cover: 2.6 });
}

function* mid(ctx, emit) {
  const out = makeOut(ctx, emit, { zMargin: 150 });     // (the band's margin in check-biomes: 5% of its far edge)
  out.full = 1.55;                                        // (fineK: the density at the default budget)
  const W = world(ctx), Ls = lightState(ctx);
  // (the cheap things that must never be cut first, then the works, the gap-fillers last: what
  // overruns the allowance at a low budget is the least of the infill)
  out.limit = ctx.count * 0.66;
  yield* shipsUnderWay(ctx, out, W, Ls, 300, 3000);
  yield* buoys(ctx, out, W, Ls, 300, 3000);
  yield* farBankLights(ctx, out, W, Ls, 300, 3000);
  yield* pylons(ctx, out, W, 300, 3000);
  yield* surrealMid(ctx, out, W, Ls);
  yield* pieces(ctx, out, W, Ls, 300, 3000);
  yield* farBankTrees(ctx, out, W, 300, 3000);
  out.limit = Infinity;
  yield* ground(ctx, out, W, Ls, { dNear: 300, dFar: 3000, power: 1.6, cover: 2.6 });
}

// The far band: the far bank's low land or the open estuary to a distant shore, set pieces beyond
// 3 km, a far shore of low dark hills, strings of far lights, and the sodium murk of the towns.
function* far(ctx, emit) {
  const out = makeOut(ctx, emit, { zMargin: 700 });
  out.full = 1.3;
  const W = world(ctx), Ls = lightState(ctx), rng = ctx.rng;
  out.limit = ctx.count * 0.6;
  yield* shipsUnderWay(ctx, out, W, Ls, 3000, 14000);
  yield* buoys(ctx, out, W, Ls, 3000, 14000);
  yield* farBankLights(ctx, out, W, Ls, 3000, 14000);
  // the hills: a low ridge line far off, dark, its crest a little lit by the afterglow (before the
  // works: where a chunk's works overrun the allowance at a low budget, a works loses its last
  // part rather than the ridge a gap)
  const hillN = Math.round(1800 * Math.sqrt(out.density));
  for (let k = 0; k < hillN; k++) {
    const x = (k + rng()) / hillN * ctx.length, wx = ctx.x0 + x;
    const d = 10500 + 2500 * noise1(wx / 7000, W.ws + 70);
    const h = 30 + 140 * Math.pow(noise1(wx / 3800, W.ws + 71), 2) + 30 * noise1(wx / 900, W.ws + 72);
    const sx = ctx.length / hillN * 1.2;
    const fill = Math.max(1, Math.round(h / 40));
    for (let j = 0; j < fill; j++) {
      const f = (j + 0.5) / fill;
      out(x, LV + h * f, -d, sx, h / fill * 0.75, 30, 0.12, 0.12, 0.14, 1, 0, 0, 0, 1, KIND.GROUND);
    }
    out(x, LV + h, -d, sx, Math.max(4, h * 0.04), 20, 0.3, 0.3, 0.38, 1, 0, 0, 0, 1, KIND.GROUND);
    if (out.due()) yield;
  }
  if (Ls.on) {
    // strings of far lights along x (roads, sea walls, a town's edge), chasing; and the murk
    for (let k = 0; k < 900 * Math.sqrt(out.density); k++) {
      const x = rng() * ctx.length, wx = ctx.x0 + x;
      const band = noise1(wx / 3000, W.ws + 73);
      if (band < 0.45) continue;
      const d = 4500 + Math.floor(rng() * 4) * 1500 + 200 * noise1(wx / 1100, W.ws + 74);
      glowPoint(out, x, LV + 3 + 10 * rng(), d, rng() < 0.75 ? SODIUM : WARMW, lampR(d), 0.12, rng() < 0.5 ? MOVE.CHASE : 0);
      if (out.due()) yield;
    }
    for (let k = 0; k < 40; k++) {
      const x = rng() * ctx.length, wx = ctx.x0 + x;
      if (noise1(wx / 3000, W.ws + 73) < 0.5) continue;
      const d = 7000 + 5000 * rng(), w = 500 + 900 * rng();
      L(out, x, LV + w * 0.12, d, w, w * 0.18, 200, [1.0, 0.58, 0.3], 0.035);
    }
  }
  yield* pieces(ctx, out, W, Ls, 3000, 14000);
  out.limit = Infinity;
  yield* ground(ctx, out, W, Ls, { dNear: 3000, dFar: 11000, power: 1.2, cover: 2.4 });
}

// Dreamlike: a coaster sailing through the air above the marsh, her lights on and her reflection
// lying on the mud below her.
function* surrealMid(ctx, out, W, Ls) {
  const topo = ctx.dials.topology || 0;
  if (topo < 0.2) return;
  for (const { i } of cellsAround(ctx, 3100, 120)) {
    const r = worldRng(ctx, 700, i);
    if (r() > 0.5 * topo + 0.2) continue;
    const wx = (i + 0.5) * 3100, d = 420 + 400 * r(), y = 55 + 50 * r();
    // (lifted first, then mirrored: her image lies deep under the marsh, seen only in the water)
    const mo = mirrorOut(out);
    const o = (x, yy, z, ...rest) => mo(x, yy + y, z, ...rest.slice(0, 11), rest[11] === KIND.LIGHT ? KIND.LIGHT : KIND.SURREAL, rest[12]);
    o.due = out.due; o.density = out.density; o.full = out.full; o.ctx = ctx; o.left = () => out.left(); o.detailK = out.detailK;
    yield* ship(ctx, o, wx - ctx.x0, d, 'coaster', { on: true, night: 1, glow: Ls.glow }, hashInts(worldSeed(ctx), 701, i), 80);
  }
}

export const estuaryBiome = {
  name: 'estuary',
  palette: PAL,
  terrain: TERRAIN,
  // a hazy, damp air: the far works go soft and the horizon turns to a sodium murk
  hazeDist: 5000,
  // blue hour: from just after sunset (20:00 in sky.js) into the first of the night, and held there
  hours: [20.2, 21.4],
  holdHours: true,
  // most of the budget is far off: the frieze of industry, the water and its mirror
  shares: { trackside: 0.1, near: 0.32, mid: 0.4, far: 0.18 },
  beatKinds: [],
  lightsOnKick: true,
  beatGain: 1.15,
  horizon: 0.12,
  sky: { stars: 0.5, clear: 0 },
  generators: { trackside, near: nearBand, mid, far },
  // where a show should stand here: this scenery's own ground (events.js)
  ground: (wx, d, terrain) => d < 14.4 ? terrain.height(wx, d) : surface(world({ terrain }), wx, d).y,
};

// For scripts: the layout for a seed string. w = _debug.at('7'); w.pieces(0, 20000)
export const _debug = {
  at(seedStr) {
    const terrain = makeTerrain(hashString(String(seedStr)), TERRAIN);
    const ctx = { terrain };
    const W = world(ctx);
    return {
      W,
      edges: (wx) => ({ marsh: W.marsh(wx), chN: W.chN(wx), chF: W.chF(wx) }),
      pieces(a, b) { const res = []; for (let i = Math.floor(a / PCELL); i <= Math.floor(b / PCELL); i++) { const P = piece(W, i); if (P) res.push({ type: P.type, x: Math.round(P.wx), d: Math.round(P.d) }); } return res; },
      infill(a, b) { const res = []; for (let i = Math.floor(a / PCELL); i <= Math.floor(b / PCELL); i++) { const F = infillAt(W, i); if (F) res.push({ type: F.type, x: Math.round(F.wx), w: Math.round(F.w), d: Math.round(F.d) }); } return res; },
      nearWorks(a, b) { const res = []; for (let i = Math.floor(a / NWCELL); i <= Math.floor(b / NWCELL); i++) { const N = nearWorksAt(W, i); if (N) res.push({ xa: Math.round(N.xa), xb: Math.round(N.xb), rack: N.rackOn, units: N.units.map((u) => `${u.type}@${Math.round(u.wx)}/${Math.round(u.d)}`) }); } return res; },
      crossings(a, b) { const res = []; for (let i = Math.floor(a / XCELL); i <= Math.floor(b / XCELL); i++) { const X = crossingAt(ctx, i); if (X) res.push({ x: Math.round(X.wx), pub: X.pub, d: Math.round(X.d) }); } return res; },
    };
  },
};
