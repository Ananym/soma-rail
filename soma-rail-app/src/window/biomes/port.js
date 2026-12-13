// "Port": a working container terminal, seen from a freight line that runs through it.
//
// The line runs along the back of the terminal, on its own level, so the scenery is 70 to 400 m
// away and large in the frame. The subject is colour and hard edges: containers in a few muted
// line colours (oxide red, dark blue, grey, green, steel blue, off-white, brown, teal; one box in
// eight a bright accent), faded and rust-streaked, paler on top, their faces drawn as rows of
// fixed-size splats with thin dark seams (boxFace) so a box keeps a crisp edge at any budget;
// steel portals; painted hulls. (The estuary has a container port too, as one far set piece
// among refineries at blue hour: this is the close view.) The line is not electrified: the
// cranes work over the sidings, and two wires across the whole frame read as black bars.
//
//   trackside  ballast, two sidings (a rake of container wagons on the far one now and then), a
//              palisade fence in stretches and concrete barriers between, stacked sleepers,
//              signals, relay cabinets
//   near       a terminal road with lorries (kit MOVE.TRAFFIC with bodies) behind the fence; then
//              the container yard: blocks of stacks two to five high, the first tier standing
//              back at 72 m, their rows running AWAY from the line, so that between the blocks
//              lanes open one after another as the train passes and the view sweeps down each
//              lane to the quay and the ships. Rubber-tyred gantries span the blocks, straddle
//              carriers and reach stackers stand in the lanes, floodlight masts rise between them;
//              a cross road with more lorries; a second tier of blocks behind. Sectors of 16
//              blocks: every third is open, the rest yard (55%), rail yard (25%: sidings under
//              rail-mounted gantries in place of the first tier) or empties depot (20%: taller,
//              drabber stacks, reach stackers); over a run that is open 33%, yard 37%, rail 17%,
//              depot 13%, and never more than two closed sectors (41 s at 100 km/h) in a row.
//              In an open sector the yard gives way to a wet dock: an impounded basin (water at
//              -1 m, so it shows over its own edge from the line) from 46 m out to a pier that
//              comes in to 200 m, with a ship moored on the pier's near face and the quay cranes
//              on the pier working it; hull, cranes and lamps are mirrored in the basin
//              (mirrorDrip), the reflections broken by glints.
//   mid        the apron and the quay, 330 to 410 m out (the pier's far face where it is open):
//              ship-to-shore cranes in a row (portal legs, the backreach toward us, the boom out
//              over the ship, down over a ship being worked or raised), container ships
//              alongside (hull with a raked stem, deck cargo bay by bay, white bridge, funnel in
//              company colours and its smoke), tugs and a pilot boat on the harbour water; across
//              the harbour, 1.2 to 2.2 km off, the far side: a bulk terminal, a tank farm, another
//              container terminal, sheds; where the harbour opens to the sea, a breakwater.
//   far        the open sea or a low far shore, ships at anchor in the roads, the cranes of another
//              port small on the skyline, a lighthouse on a headland.
//
// LIGHT. It works at any hour (no holdHours). By day everything is plain paint with baked sun from
// the left (-x): the faces toward the window at 0.84, the west faces in full sun, the east faces in
// shade. From dusk (ctx.hour; on from about 19:20) the terminal lights itself, since the land is
// tinted to about a fifth at night. Lit surfaces are drawn as lights laid over their own splats
// (litOver: the paint times how lit it is, so a lit face keeps its livery, seams and corrugation and
// is never paler than by day). Under each floodlight mast (cool LED or warmer metal halide, by mast)
// the paving and its markings are lit in a pool falling off over 30 to 50 m, dimly down the lanes,
// and the road lamps add sodium pools on the roads. The stacks near the masts are lit: the ends
// toward the line most (the masts stand on the line's side of the first tier), at up to 0.7 of
// day, more up the stack, falling off down the lane; the long side turned to the mast at about
// 0.45, the other in deep shadow. Gantries, straddle carriers and reach stackers are lit in their
// own paint (NL) with cab windows, beacons and work lamps, the boxes they carry crisp and lit.
// Ships: deck floods over the cargo, which is lit in its colours, the hull faintly, lit bridge
// windows; the quay cranes' boom lights. In the basin each lamp's reflection is a point at the
// waterline with a streak down the water below it.
//
// THE BEAT. The stacks are the chorus (kit chorus(): eight groups, each row of a block, front and
// sides together, takes one from a world hash, so on each beat a different few stacks across the
// yard swell and brighten a little). Lamp rows along x (road lamps, the floodlight masts, the
// quay's lamps, the lamps on the pier's coping) are MOVE.CHASE; with lightsOnKick the other lights
// answer the kick, the basin's night glints among them. The flashing lamps take chorus groups
// (beacon(): the amber beacons on gantries, straddle carriers and reach stackers, and the red
// lamps on the quay cranes, apex and boom tip half a turn apart), so they blink in turns across
// the terminal. Cranes, gantries, vehicles, ships and buildings are rigid and still (MOVE.STILL;
// beatKinds is empty).
// Funnel smoke MOVE.VAPOUR. Lorries run on the terminal roads (MOVE.TRAFFIC; the preview draws
// these parked, as pale smears). Gulls fly through the flight helpers (bursts of beats).
//
// Layout: one pure function of the world seed (world(ctx)). Blocks sit in world cells along x,
// sectors are runs of 16 cells, berths 460 m cells, the far side's pieces 600 m cells, everything
// drawn from world hashes, so a thing cut by a chunk border is drawn identically on both sides; a
// set piece belongs to the band its anchor distance falls in. Only ground fills use ctx.rng. Splat
// sizes come from distance and budget; the near and mid bands first run their props into a
// counting emitter (fitK), and if they would take more than their share of the count every prop's
// splats coarsen until they fit, so nothing is dropped and no band has a fixed cost. Rows in a
// block are mostly one line's boxes, as yards stack them. Things drawn in one go (a crane, a ship,
// a gantry, a box face) go through drip(), which buffers and replays them with yields.
//
// Surreal dials (all 0 at level 0):
//   scale     some rows of boxes stacked to impossible heights, towers of thirty boxes
//   topology  a container ship sailing in the air above the quay; a row of containers floating
//             end to end over the yard
//   logic     a quay crane carrying a house in its spreader
import { hashInts, hashString, makeRng, noise1, noise2 } from '../rng.js';
import { makeTerrain } from '../terrain.js';
import {
  KIND, MOVE, makeOut, worldSeed, cellsAround, detail, mul3, mix3, smooth, clamp, lerp,
  quatXTo, chorus, flightCell, flyBody, flyWing, FLIGHT, FLY_CELL, Q_ID, BODY, trafficBody, house,
} from './kit.js';

const PAL = {
  ground: [0.4, 0.4, 0.39],
  // what shows through any hole below the horizon: the grey of the paving and of the sea far off
  underlay: [0.36, 0.38, 0.39],
  foliage: [0.2, 0.28, 0.14],
};

// Terrain: dead flat. The track is on the terminal's own level; the ground beyond the ballast
// shoulder sits half a metre below rail level everywhere.
const TERRAIN = { cutting: 0.5, roll: 0, rise: 0, hills: 0, mountains: 0 };
const DECK = -0.5;        // the terminal's paving
const LV = -4.6;          // the harbour's water
const STILL = MOVE.STILL;
const SOLID = MOVE.SOLID;
const KB = KIND.BUILDING;

// ---------------------------------------------------------------------------------------------
// Colours. Natural surfaces stay <= 0.8; lights pin a channel at 1.0.
// ---------------------------------------------------------------------------------------------
// Container liveries. The first eight are the lines' and lessors' everyday colours, muted and
// weathered (oxide red, dark blue, grey, green...): most boxes are these. The last six are the
// bright ones, kept as accents (a box picks one about one time in eight).
const LIV = [
  [0.44, 0.13, 0.09],   // oxide red
  [0.11, 0.19, 0.34],   // dark blue
  [0.43, 0.44, 0.45],   // grey
  [0.13, 0.29, 0.19],   // dark green
  [0.3, 0.43, 0.53],    // steel blue
  [0.6, 0.6, 0.57],     // off-white
  [0.36, 0.21, 0.13],   // brown
  [0.1, 0.28, 0.3],     // dark teal
  [0.74, 0.36, 0.07],   // orange
  [0.56, 0.11, 0.32],   // magenta
  [0.72, 0.6, 0.14],    // yellow
  [0.64, 0.1, 0.07],    // bright red
  [0.34, 0.58, 0.72],   // sky blue
  [0.2, 0.2, 0.22],     // charcoal
];
const N_COMMON = 8;
// the empties depot: faded leasing boxes
const DRAB = [[0.5, 0.48, 0.44], [0.44, 0.3, 0.2], [0.56, 0.52, 0.44], [0.38, 0.38, 0.4], [0.52, 0.28, 0.16], [0.62, 0.6, 0.56], [0.3, 0.34, 0.4], [0.48, 0.42, 0.3]];
const C = {
  ballast: [0.38, 0.35, 0.32],
  ballastDark: [0.27, 0.25, 0.23],
  sleeper: [0.42, 0.41, 0.39],
  rail: [0.33, 0.3, 0.28],
  railTop: [0.62, 0.62, 0.62],
  gravel: [0.46, 0.43, 0.38],
  weeds: [0.32, 0.36, 0.2],
  paving: [0.53, 0.52, 0.49],
  pavingB: [0.47, 0.46, 0.44],
  asphalt: [0.25, 0.25, 0.26],
  lineW: [0.76, 0.76, 0.74],
  lineY: [0.78, 0.62, 0.12],
  steel: [0.3, 0.31, 0.32],
  steelDark: [0.16, 0.16, 0.17],
  galv: [0.52, 0.54, 0.54],
  fence: [0.24, 0.32, 0.27],
  concrete: [0.58, 0.57, 0.54],
  concreteDark: [0.36, 0.36, 0.35],
  rtg: [0.78, 0.64, 0.12],
  straddle: [0.74, 0.74, 0.72],
  straddleAcc: [0.14, 0.32, 0.6],
  reach: [0.74, 0.5, 0.08],
  cabGlass: [0.1, 0.13, 0.16],
  tyre: [0.07, 0.07, 0.08],
  water: [0.17, 0.26, 0.31],
  waterFar: [0.24, 0.33, 0.39],
  glint: [0.74, 0.76, 0.74],
  wake: [0.66, 0.7, 0.7],
  superW: [0.76, 0.76, 0.74],
  windowDay: [0.12, 0.15, 0.18],
  boot: [0.46, 0.1, 0.07],
  smoke: [0.36, 0.35, 0.35],
  farLand: [0.32, 0.34, 0.3],
  farHill: [0.36, 0.4, 0.38],
  rock: [0.44, 0.43, 0.41],
  armour: [0.62, 0.61, 0.58],
  silo: [0.66, 0.64, 0.6],
  tank: [0.72, 0.72, 0.7],
  shed: [0.5, 0.52, 0.54],
  shedRoof: [0.4, 0.42, 0.44],
  wagon: [0.18, 0.18, 0.19],
  cabinet: [0.5, 0.52, 0.5],
};
const HULLS = [[0.08, 0.08, 0.09], [0.1, 0.16, 0.3], [0.38, 0.1, 0.08], [0.1, 0.24, 0.16], [0.42, 0.43, 0.45], [0.14, 0.3, 0.44]];
const FUNNELS = [[0.66, 0.11, 0.07], [0.12, 0.24, 0.52], [0.76, 0.38, 0.08], [0.12, 0.42, 0.22], [0.72, 0.72, 0.7], [0.74, 0.62, 0.16]];
// quay crane paint, one per terminal (three berths)
const CRANES = [[0.14, 0.32, 0.58], [0.72, 0.22, 0.08], [0.72, 0.72, 0.7], [0.32, 0.56, 0.72], [0.16, 0.44, 0.26]];
const PILES = [[0.46, 0.22, 0.14], [0.12, 0.12, 0.13], [0.66, 0.56, 0.32], [0.62, 0.55, 0.42]];

const FLOOD = [1.0, 0.93, 0.8];
const SODIUM = [1.0, 0.62, 0.26];
const WHITE = [0.92, 0.96, 1.0];
const WARMW = [1.0, 0.86, 0.66];
const WINDOW = [1.0, 0.78, 0.5];
const RED = [1.0, 0.08, 0.05];
const GREEN = [0.2, 1.0, 0.45];
const AMBER = [1.0, 0.6, 0.1];
const HEAD = [1.0, 0.95, 0.82];
const TAIL = [1.0, 0.09, 0.05];
// a colour as a light: its brightest channel at 1, mixed a little toward the floodlight's white
function litOf(c, w = 0.3) {
  const m = mix3(c, mul3(FLOOD, Math.max(c[0], c[1], c[2])), w);
  const k = Math.max(m[0], m[1], m[2]) || 1;
  return [m[0] / k, m[1] / k, m[2] / k];
}
// A surface lit at night, drawn as a light laid over it: t is the colour the surface should show
// (its own paint times how lit it is, never paler than by day). The light is t at full brightness
// with t's brightest channel as its opacity, which over a surface tinted dark gives about t.
// Returns [r, g, b, opacity], or null when too dim to draw.
function litOver(t) {
  const m = Math.max(t[0], t[1], t[2]);
  if (m < 0.012) return null;
  return [t[0] / m, t[1] / m, t[2] / m, Math.min(1, m)];
}
const LIVLIT = LIV.map((c) => litOf(c));
// the floodlights' two lamp types: cool LED and warmer metal halide (by mast)
const LAMP_COOL = [0.9, 0.96, 1.0], LAMP_WARM = [1.0, 0.9, 0.72];

// ---------------------------------------------------------------------------------------------
// Time of day: the terminal works through the night and lights itself from dusk.
// ---------------------------------------------------------------------------------------------
function lightState(ctx) {
  const h = ctx.hour != null ? (((ctx.hour % 24) + 24) % 24) : 12;
  const night = h >= 12 ? smooth(19.0, 20.4, h) : 1 - smooth(5.6, 6.9, h);
  return { h, night, on: night > 0.22 };
}

// ---------------------------------------------------------------------------------------------
// The world
// ---------------------------------------------------------------------------------------------
const P = 36;                 // a block's cell along x (block and the lane beside it)
const ROWP = 2.62, BOXW = 2.44, BAYP = 12.5, BOXL = 12.19, TIER = 2.59;
const SECT = 16;              // cells in a sector
// (The first tier stands back from the road behind an apron of open paving, so that its stacks
// are 70 m off or more: a box there is big enough to draw with clean edges, and the yard does not
// wall off the frame.)
const T1 = 72, T2 = 154;      // near edge of the first and second tier of blocks
const NB = 6;                 // bays (40 ft slots) along d: the array stride, and the second tier's
const NB1 = 5;                // the first tier's
const NBR = [NB1, NB];
const T1F = T1 + NB1 * BAYP, T2F = T2 + NB * BAYP;
const ROAD1 = [33.2, 36.8];   // the perimeter road's two lane lines (against, with the train)
const ROAD2 = [140.5, 145.5]; // the cross road's
const MAST_D = [62, 192];     // floodlight masts stand in every other lane at these distances
const EYE = 2.6;              // the eye's height above rail level
const BASIN = 46;             // in open stretches, where our land ends at a basin (behind the road)
const LVB = -1.0;             // the basin's water: an impounded wet dock, kept high behind its lock
const BERTH = 460;
const OCELL = 600;

const worlds = new Map();
function world(ctx) {
  const ws = worldSeed(ctx);
  let W = worlds.get(ws);
  if (W) return W;
  W = {
    ws,
    // the quay edge: 330..410 m out, slow
    dq: (wx) => 330 + 80 * noise1(wx / 5200, ws + 11),
    // where the harbour opens to the sea (0 closed .. 1 open): no far side there, a breakwater
    mouth: (wx) => smooth(0.56, 0.7, noise1(wx / 6400, ws + 12)),
    sectors: new Map(), blocks: new Map(), berths: new Map(), opp: new Map(),
    wind: (ws & 1) ? 1 : -1,
  };
  // the far side of the harbour: its quay, and how deep its land runs before the sea again
  W.dh = (wx) => W.dq(wx) + 880 + 900 * noise1(wx / 4100, ws + 13);
  W.dl = (wx) => W.dh(wx) + 380 + 420 * noise1(wx / 2300, ws + 14);
  // the breakwater, where the harbour opens
  W.db = (wx) => W.dq(wx) + 1350 + 420 * noise1(wx / 3300, ws + 15);
  worlds.set(ws, W);
  if (worlds.size > 6) worlds.delete(worlds.keys().next().value);
  return W;
}
function cache(map, k, make) {
  let v = map.get(k);
  if (v !== undefined) return v;
  v = make();
  map.set(k, v);
  if (map.size > 900) map.delete(map.keys().next().value);
  return v;
}
const SECTOR_TYPES = ['yard', 'yard', 'rail', 'yard', 'depot', 'open', 'yard', 'rail'];
// Every third sector is open (the basin, with a ship across the water: the best view, so it comes
// round about once a minute at 100 km/h); the others are yard, rail yard or empties depot.
function sector(W, s) {
  return cache(W.sectors, s, () => {
    if ((((s % 3) + 3) % 3) === W.ws % 3) return 'open';
    const u = makeRng(hashInts(W.ws, 100, s))();
    return u < 0.55 ? 'yard' : u < 0.8 ? 'rail' : 'depot';
  });
}
// How much of the basin there is at wx (0 none .. 1): open sectors, eased in and out at their ends.
function openAt(W, wx) {
  const SL = SECT * P, s = Math.floor(wx / SL), u = wx - s * SL;
  if (sector(W, s) !== 'open') return 0;
  return smooth(20, 110, u) * (1 - smooth(SL - 110, SL - 20, u));
}
// The basin's near edge at wx: our land ends there and water runs out to the pier at dq. Where
// there is no basin, dq (no water short of the quay).
function basinAt(W, wx) {
  const o = openAt(W, wx);
  return o <= 0.5 ? W.dq(wx) : lerp(W.dq(wx), BASIN, smooth(0.5, 0.85, o));
}
// In open stretches our quay is a pier across the basin, its face 200 m out (the near band draws it,
// its ship and cranes); it runs back to the quay line at the stretch's ends.
const PIERD = 200;
function quayAt(W, wx) {
  const o = openAt(W, wx);
  return o <= 0.5 ? W.dq(wx) : lerp(W.dq(wx), PIERD, smooth(0.5, 0.85, o));
}
// The pier's land: from its face at quayAt to quayAt + PIER, then the harbour again.
const PIER = 72;
// A block of stacks in cell i: rows of boxes side by side along x, each row running away from the
// line through NB bays, in two tiers (T1 near, T2 behind the cross road). H[row * NB + bay] is the
// stack's height in boxes (0: an empty slot).
function block(W, i) {
  return cache(W.blocks, i, () => {
    const type = sector(W, Math.floor(i / SECT));
    const r = makeRng(hashInts(W.ws, 110, i));
    const rows = 6 + Math.floor(r() * 3);
    const bw = rows * ROWP - (ROWP - BOXW);
    const cx = (i + 0.5) * P + (r() - 0.5) * 3;
    const B = { i, type, rows, bw, cx, xl: cx - bw / 2, xr: cx + bw / 2, reg: [null, null], rtg: [null, null], seed: hashInts(W.ws, 111, i) };
    const tall = (lo, hi, zero) => {
      const H = new Uint8Array(rows * NB);
      const L = lo + Math.floor(r() * (hi - lo + 1));
      for (let k = 0; k < H.length; k++) {
        const u = r();
        H[k] = u < zero ? 0 : clamp(L + (u < 0.14 ? -1 : u > 0.94 ? 1 : 0), 1, hi + 1);
      }
      return H;
    };
    const missing = r() < 0.07;
    if (!missing && (type === 'yard' || type === 'depot')) {
      B.reg[0] = type === 'depot' ? tall(4, 5, 0.03) : tall(2, 4, 0.05);
      for (let row = 0; row < rows; row++) for (let b = NB1; b < NB; b++) B.reg[0][row * NB + b] = 0;
    }
    const mid2 = r();
    if (!(missing && mid2 < 0.5) && type !== 'open') B.reg[1] = tall(3, 5, 0.04);
    // a gantry over the block (yard), its legs straddling it, the lorry lane on its east side
    if (B.reg[0] && type === 'yard' && r() < 0.5) B.rtg[0] = { d: T1 + 6 + r() * (NB1 * BAYP - 14), u: r() };
    if (B.reg[1] && type !== 'open' && r() < 0.35) B.rtg[1] = { d: T2 + 6 + r() * (NB * BAYP - 14), u: r() };
    B.u = r(); B.v = r(); B.w = r();
    return B;
  });
}
// The box at (block, region, row, bay, tier): its livery, whether its door end faces the line, and
// (for a 40 ft slot holding two 20 ft boxes) the second box's livery.
const BX = { c: 0, door: false, two: false, c2: 0, fade: 0, rust: 0 };
// (A row is mostly one line's boxes, as yards stack them by line and destination.)
function boxAt(W, B, reg, row, bay, t) {
  const h = hashInts(W.ws, 130 + reg, B.i, row * 16 + bay, t);
  const n = B.type === 'depot' ? DRAB.length : LIV.length;
  const pick = (v) => (B.type === 'depot' ? v % n : ((v & 7) ? (v >>> 3) % N_COMMON : N_COMMON + (v >>> 3) % (n - N_COMMON)));
  const hr = hashInts(W.ws, 129 + reg, B.i, row);
  BX.c = ((h >>> 20) & 7) < 6 ? (B.type === 'depot' ? hr % n : (hr >>> 3) % N_COMMON) : pick(h & 0xff);
  BX.fade = ((h >>> 24) & 255) / 255;
  BX.rust = (h >>> 16) & 15;
  BX.door = ((h >>> 8) & 1) === 1;
  BX.two = ((h >>> 9) & 7) < 2;
  BX.c2 = pick((h >>> 12) & 0xff);
  return BX;
}
// Ships at our quay: one berth cell holds a ship (or not) and its cranes.
function berth(W, j) {
  return cache(W.berths, j, () => {
    const r = makeRng(hashInts(W.ws, 200, j));
    const has = r() < 0.74;
    const len = 210 + 150 * r(), beam = 32 + 14 * r();
    const x = (j + 0.5) * BERTH + (r() - 0.5) * (BERTH - len - 30) * 0.8;
    const S = { j, has, len, beam, x, dir: r() < 0.5 ? 1 : -1, hull: Math.floor(r() * HULLS.length), funnel: Math.floor(r() * FUNNELS.length), seed: hashInts(W.ws, 201, j), cranes: [] };
    const tcol = CRANES[(hashInts(W.ws, 202, Math.floor(j / 3)) >>> 3) % CRANES.length];
    S.craneCol = tcol;
    const nC = 3 + Math.floor(r() * 3);
    for (let k = 0; k < nC; k++) {
      const cx = j * BERTH + 50 + (k + 0.5) * (BERTH - 100) / nC + (r() - 0.5) * 14;
      const over = has && Math.abs(cx - x) < len / 2 - 15;
      S.cranes.push({ x: cx, up: !over || r() < 0.3, t: r(), house: r() });
    }
    return S;
  });
}
// The ship in an open stretch's basin, moored on the pier's near face: one per open sector, in its
// middle (nine times in ten), short enough to lie wholly in the basin.
function basinShip(W, s) {
  return cache(W.berths, -1 - s, () => {
    const r = makeRng(hashInts(W.ws, 205, s));
    const has = r() < 0.9;
    const len = 210 + 110 * r(), beam = 32 + 12 * r();
    const x = (s + 0.5) * SECT * P + (r() - 0.5) * 20;
    return { j: -1 - s, basin: true, has, len, beam, x, dir: r() < 0.5 ? 1 : -1, hull: Math.floor(r() * HULLS.length), funnel: Math.floor(r() * FUNNELS.length), seed: hashInts(W.ws, 206, s), cranes: [] };
  });
}
// The far side's pieces, one per cell
const OPP_TYPES = ['bulk', 'tanks', 'boxes', 'sheds', 'bulk', 'boxes'];
function oppPiece(W, i) {
  return cache(W.opp, i, () => {
    const r = makeRng(hashInts(W.ws, 300, i));
    const wx = (i + 0.5) * OCELL;
    if (W.mouth(wx) > 0.3 || r() < 0.12) return null;
    return { i, wx, type: OPP_TYPES[(Math.floor(r() * 6) + (W.ws % 6)) % 6], seed: hashInts(W.ws, 301, i), u: r(), v: r() };
  });
}

// ---------------------------------------------------------------------------------------------
// Emit helpers
// ---------------------------------------------------------------------------------------------
function L(out, x, y, d, sx, sy, sz, c, o, mv = 0) {
  return out(x, y, -d, sx, sy, sz, c[0], c[1], c[2], o, 0, 0, 0, 1, KIND.LIGHT, mv);
}
function glowPoint(out, x, y, d, c, r, halo = 0.14, mv = 0, hk = 4) {
  L(out, x, y, d, r, r, r, c, 1, mv);
  if (halo > 0) L(out, x, y, d + 0.05, r * hk, r * hk, r * 1.5, c, halo, mv);
}
const lampR = (d) => Math.max(0.08, 0.0009 * d);
// An out that tags every splat with one motion class (unless the splat names its own).
const tagged = new WeakMap();
// Run a builder that draws in one go into a buffer, then replay it with yields every ~400 splats
// (a crane or a ship is a few thousand splats, more than the loop may wait between yields).
function* drip(o, build) {
  const buf = [];
  const cap = (...a) => { buf.push(a); };
  cap.due = () => false; cap.left = o.left; cap.ctx = o.ctx; cap.density = o.density; cap.detailK = o.detailK; cap.q = o.q;
  const g = build(cap);
  if (g && g.next) while (!g.next().done);
  for (let i = 0; i < buf.length; i++) {
    o(...buf[i]);
    if (o.due()) yield;
  }
}
// As drip(), and then each splat again as seen in the basin's still water: the mirror image about
// the water plane (LV), moved along the line of sight onto the water (scaled about the eye by t,
// so it lands at the water's surface and keeps its size in the frame), darkened toward the water's
// colour. Only where that point of the water is in view (beyond the basin's near edge, short of the
// pier) and inside the mid band's reach.
function* mirrorDrip(o, build, ctx, W, minD = 152) {
  const buf = [];
  const cap = (...a) => { buf.push(a); };
  cap.due = () => false; cap.left = o.left; cap.ctx = o.ctx; cap.density = o.density; cap.detailK = o.detailK; cap.q = o.q;
  const g = build(cap);
  if (g && g.next) while (!g.next().done);
  for (let i = 0; i < buf.length; i++) {
    o(...buf[i]);
    if (o.due()) yield;
  }
  const wc = C.water;
  for (let i = 0; i < buf.length; i++) {
    const [x, y, z, sx, sy, sz, r, gg, b, op = 1, qx = 0, qy = 0, qz = 0, qw = 1, kind = KIND.OTHER] = buf[i];
    if (y <= LVB + 0.05) continue;
    const d = -z, ym = 2 * LVB - y, t = (EYE - LVB) / (EYE - ym), dw = d * t, wx = x + ctx.x0;
    if (kind === KIND.LIGHT && op > 0.5 && Math.max(sx, sy, sz) < 1.2) {
      // a lamp: on rippled water its reflection is a column straight down the frame from the
      // waterline under it toward the eye. Drawn as a thin sheet standing on the water part way out,
      // as tall as the water beyond it looks, so it covers that water in a vertical streak whatever
      // the eye's x; brightest at the far end, under the lamp.
      const qz = quayAt(W, wx) - 2, vz = Math.max(basinAt(W, wx) * (EYE - LVB) / EYE + 2, minD);
      const dd = Math.max(vz, 0.5 * qz);
      if (qz - dd < 3) continue;
      const h = (EYE - LVB) * (1 - dd / qz), w = Math.max(sx * 1.1, 0.0022 * dd);
      o(x, LVB + 0.84 * h, -dd, w, 0.12 * h, 0.02, r, gg, b, 0.6, 0, 0, 0, 1, KIND.LIGHT, STILL);
      o(x, LVB + 0.58 * h, -dd, w * 0.8, 0.2 * h, 0.02, r, gg, b, 0.32, 0, 0, 0, 1, KIND.LIGHT, STILL);
      o(x, LVB + 0.24 * h, -dd, w * 0.65, 0.2 * h, 0.02, r, gg, b, 0.16, 0, 0, 0, 1, KIND.LIGHT, STILL);
      if (o.due()) yield;
      continue;
    }
    if (dw < Math.max(basinAt(W, wx) + 1.5, minD) || dw > quayAt(W, wx) - 1.5) continue;
    // (a face's splat lies flat on the water, as deep as its height would look; a member keeps its
    // slant, mirrored)
    const flat = qx === 0 && qy === 0 && qz === 0;
    const dz = (sz + sy * dw / (EYE - LVB)) * t;
    const lt = kind === KIND.LIGHT;
    const cr = lt ? r : r * 0.55 + wc[0] * 0.3, cg = lt ? gg : gg * 0.55 + wc[1] * 0.3, cb = lt ? b : b * 0.55 + wc[2] * 0.3;
    const oo = lt ? op * 0.5 : op * 0.82, kd = lt ? KIND.LIGHT : KIND.GROUND;
    if (flat) o(x, LVB + 0.03, -dw, sx * t, 0.02, dz, cr, cg, cb, oo, 0, 0, 0, 1, kd, STILL);
    else o(x, LVB + 0.03, -dw, sx * t, sy * t, sz * t, cr, cg, cb, oo, -qx, qy, -qz, qw, kd, STILL);
    if (o.due()) yield;
  }
}
function withMove(out, move) {
  let byMove = tagged.get(out);
  if (!byMove) { byMove = new Map(); tagged.set(out, byMove); }
  let m = byMove.get(move);
  if (m) return m;
  m = (x, y, z, sx, sy, sz, r, g, b, o = 1, qx = 0, qy = 0, qz = 0, qw = 1, kind = KIND.OTHER, mv = 0) => out(x, y, z, sx, sy, sz, r, g, b, o, qx, qy, qz, qw, kind, mv || (kind === KIND.LIGHT ? 0 : move));
  m.due = out.due; m.left = () => out.left(); m.ctx = out.ctx; m.density = out.density; m.detailK = out.detailK;
  Object.defineProperty(m, 'n', { get: () => out.n });
  Object.defineProperty(m, 'limit', { get: () => out.limit, set: (v) => { out.limit = v; } });
  m.q = (x, y, z, sx, sy, sz, c, o, q, kind) => m(x, y, z, sx, sy, sz, c[0], c[1], c[2], o, q ? q[0] : 0, q ? q[1] : 0, q ? q[2] : 0, q ? q[3] : 1, kind);
  byMove.set(move, m);
  return m;
}
const nearX = (ctx, x, half) => x + half > -6 && x - half < ctx.length + 6;
// The radius of a steel member w wide at distance d: a splat shows to about twice its radius, so
// about 0.3 of the width; never thinner than a line the GPU can draw there.
const mr = (out, d, w) => Math.max(w * 0.3, 0.00055 * d / Math.sqrt(Math.min(1, out.density)));
// A straight member from a to b (chunk-local x, y, distance), r thick, with a motion class: kit
// strut() laid with enough pieces that they overlap at any length.
// NL: while a machine under the floods is drawn at night, how strongly its members are lit (a light
// in their own colour laid over each piece); 0 otherwise.
let NL = 0;
function beam(o, ax, ay, ad, bx, by, bd, r, c, kind = KIND.MAST, mv = STILL, nMax = 90) {
  const dx = bx - ax, dy = by - ay, dz = -(bd - ad), len = Math.hypot(dx, dy, dz) || 1e-6;
  // (pieces about 2.6 radii long, or up to 1/200 of the distance: a piece's end overshoots the
  // member's by about 0.7 of a piece, which stays a few pixels at any range)
  const n = clamp(Math.ceil(len / Math.max(r * 2.6, 0.005 * Math.min(ad, bd) * (o.detailK || 1))), 1, nMax);
  const q = quatXTo(dx / len, dy / len, dz / len), sl = Math.max(r, (len / n) * 0.62);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    o(ax + dx * t, ay + dy * t, -ad + dz * t, sl, r, r, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], kind, mv);
  }
  if (NL > 0 && kind !== KIND.WIRE && len > 1.2) {
    const lc = litOver([c[0] * NL, c[1] * NL, c[2] * NL]);
    if (lc) for (let i = 0; i < n; i += 1) {
      const t = (i + 0.5) / n;
      o(ax + dx * t, ay + dy * t, -ad + dz * t, sl, r * 1.05, r * 1.05, lc[0], lc[1], lc[2], lc[3], q[0], q[1], q[2], q[3], KIND.LIGHT, mv);
    }
  }
  return n;
}
// An axis-aligned flat rectangle filled with splats lying in it, on a grid whose cells are at most
// 1.5 splat radii across, so neighbours overlap at any budget. axis 0: a face toward the line (at
// distance `fixed`, spanning x from a0 to a1); axis 1: a face across the line (at chunk-local x
// `fixed`, spanning distance a0 to a1). sa, sy: the splat radii wanted along a and up. tone(a, b, i,
// j) scales the colour (a, b in 0..1 across the face; return 0 to leave a splat out).
let PSIDE = 0;     // which way an across-the-line plate faces (-1 west, +1 east), for its night light
function plate(o, axis, fixed, a0, a1, y0, y1, sa, sy, c, kind, mv, tone) {
  const A = a1 - a0, V = y1 - y0;
  if (!(A > 0 && V > 0)) return 0;
  const nu = Math.max(1, Math.round(A / (1.5 * sa))), nv = Math.max(1, Math.round(V / (1.5 * sy)));
  const gu = A / nu, gv = V / nv, eu = gu * 0.68, ev = gv * 0.68;
  for (let i = 0; i < nu; i++) {
    const a = (i + 0.5) / nu, pa = a0 + (i + 0.5) * gu;
    for (let j = 0; j < nv; j++) {
      const k = tone ? tone(a, (j + 0.5) / nv, i, j) : 1;
      if (k <= 0) continue;
      const py = y0 + (j + 0.5) * gv;
      if (axis === 0) o(pa, py, -fixed, eu, ev, 0.03, c[0] * k, c[1] * k, c[2] * k, 1, 0, 0, 0, 1, kind, mv);
      else o(fixed, py, -pa, 0.03, ev, eu, c[0] * k, c[1] * k, c[2] * k, 1, 0, 0, 0, 1, kind, mv);
      // (a machine at work at night: its paint lit, as a light over each splat, on the side seen)
      if (NL > 0) {
        const g = NL * Math.min(k, 1.2) * (axis === 0 ? 1 : PSIDE > 0 ? 0.55 : 0.85);
        const lc = litOver([c[0] * g, c[1] * g, c[2] * g]);
        if (lc) {
          if (axis === 0) o(pa, py, -(fixed - 0.03), eu, ev, 0.03, lc[0], lc[1], lc[2], lc[3], 0, 0, 0, 1, KIND.LIGHT, mv);
          else o(fixed + 0.03 * (PSIDE || -1), py, -pa, 0.03, ev, eu, lc[0], lc[1], lc[2], lc[3], 0, 0, 0, 1, KIND.LIGHT, mv);
        }
      }
    }
  }
  return nu * nv;
}
// A box's face with clean edges at any budget. A splat's edge is as soft as its radius, so the
// rows are not sized from the budget: a thin seam along each long edge (the box's rails, its
// radius about a pixel), a narrow band inside it, and two rows filling the middle, each row's
// splats overlapping the next. Only the splats' length along the face (su: the corrugation's
// stroke) comes from distance and budget. crisp: the vertical edges get the same treatment (a box
// end facing the line, whose sides stand against a lane). Tone as for plate().
const seamR = (d) => clamp(0.0007 * d, 0.03, 0.2);
// FLK, FLC: while a floodlit box is drawn at night, how lit it is (its paint times FLK: 0.45 to 0.7
// of day near a mast; 0 none) and the lamp's colour (FLC.side: which way an across face looks).
// Each splat of its faces gets a light of the same shape laid over it (litOver), so the face keeps
// its livery, edges, seams and corrugation.
let FLK = 0, FLC = null;
function boxFace(o, axis, fixed, a0, a1, y0, y1, su, c, kind, mv, tone, dist, crisp = false) {
  const A = a1 - a0, V = y1 - y0;
  if (!(A > 0 && V > 0)) return 0;
  const se = Math.min(seamR(dist), V * 0.06);
  const gv = V / 3.72, sI = 0.68 * gv, m = 0.86 * gv;
  // (a face under about 22 px tall, 1080p: a seam at each edge and one row between)
  const small = 1158 * V / dist < 22;
  const rows = small ? [[2 * se, se], [V / 2, V / 4], [V - 2 * se, se]]
    : [[2 * se, se], [0.56 * m, 0.25 * m], [m + gv / 2, sI], [m + 1.5 * gv, sI], [V - 0.56 * m, 0.25 * m], [V - 2 * se, se]];
  if (small && 1158 * A / dist < 40) crisp = false;
  // columns: uniform, or (crisp) a seam and a band at each end and uniform between
  const cols = [];
  if (crisp && A > 6 * su) {
    const gu0 = 1.5 * su, mu = 0.86 * gu0;
    const nu = Math.max(1, Math.round((A - 2 * mu) / gu0)), gu = (A - 2 * mu) / nu;
    cols.push([2 * se, se], [0.56 * mu, 0.25 * mu]);
    for (let i = 0; i < nu; i++) cols.push([mu + (i + 0.5) * gu, 0.68 * gu]);
    cols.push([A - 0.56 * mu, 0.25 * mu], [A - 2 * se, se]);
  } else {
    const nu = Math.max(1, Math.round(A / (1.5 * su))), gu = A / nu;
    for (let i = 0; i < nu; i++) cols.push([(i + 0.5) * gu, 0.68 * gu]);
  }
  for (let i = 0; i < cols.length; i++) {
    const [ca, eu] = cols[i], pa = a0 + ca, a = ca / A;
    for (let j = 0; j < rows.length; j++) {
      const [cy, ev] = rows[j];
      const k = tone ? tone(a, cy / V, i, j) : 1;
      if (k <= 0) continue;
      const py = y0 + cy;
      if (axis === 0) o(pa, py, -fixed, eu, ev, 0.03, c[0] * k, c[1] * k, c[2] * k, 1, 0, 0, 0, 1, kind, mv);
      else o(fixed, py, -pa, 0.03, ev, eu, c[0] * k, c[1] * k, c[2] * k, 1, 0, 0, 0, 1, kind, mv);
      if (FLK > 0) {
        // (brighter up the stack, toward the lamps 34 m up)
        const g = FLK * Math.min(k, 1.3) * (0.82 + 0.18 * clamp((py - DECK) / 13, 0, 1));
        const lc = litOver([c[0] * g * FLC[0], c[1] * g * FLC[1], c[2] * g * FLC[2]]);
        if (lc) {
          if (axis === 0) o(pa, py, -(fixed - 0.02), eu, ev, 0.03, lc[0], lc[1], lc[2], lc[3], 0, 0, 0, 1, KIND.LIGHT, mv);
          else o(fixed + (FLC.side || 0), py, -pa, 0.03, ev, eu, lc[0], lc[1], lc[2], lc[3], 0, 0, 0, 1, KIND.LIGHT, mv);
        }
      }
    }
  }
  return cols.length * rows.length;
}
// A solid box (axis-aligned): the face toward the line, both ends, and the top when it is below the
// eye. x0..x1 chunk-local, d0..d1 distance, y0..y1. Tones: the front 0.84, west end in sun, east in
// shade, top lit.
function boxSolid(o, x0, x1, d0, d1, y0, y1, s, c, kind = KB, mv = STILL, top = true) {
  let n = plate(o, 0, d0, x0, x1, y0, y1, s, s, mul3(c, 0.84), kind, mv);
  PSIDE = -1; n += plate(o, 1, x0, d0, d1, y0, y1, s * 1.6, s, c, kind, mv);
  PSIDE = 1; n += plate(o, 1, x1, d0, d1, y0, y1, s * 1.6, s, mul3(c, 0.6), kind, mv);
  PSIDE = 0;
  if (top && y1 < 2.4) {
    // (a top below the eye: a face lying flat)
    const nu = Math.max(1, Math.round((x1 - x0) / (1.5 * s))), nv = Math.max(1, Math.round((d1 - d0) / (2.4 * s)));
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) o(x0 + (i + 0.5) * (x1 - x0) / nu, y1, -(d0 + (j + 0.5) * (d1 - d0) / nv), (x1 - x0) / nu * 0.68, 0.03, (d1 - d0) / nv * 0.68, c[0] * 1.05, c[1] * 1.05, c[2] * 1.05, 1, 0, 0, 0, 1, kind, mv);
    n += nu * nv;
  }
  return n;
}

// A box carried by a machine (straddle carrier, reach stacker): its face toward the line and both
// long or short sides, crisp like the stacks', lit by night (NL) in its own colour.
function carriedBox(o, x0, x1, d0, d1, y0, y1, col, s) {
  const lamp = LAMP_WARM;
  const g = NL * 1.3;
  TD = false; TRUST = 0; TTWO = false;
  FLK = g; FLC = lamp;
  boxFace(o, 0, d0, x0, x1, y0, y1, Math.min(s, 0.3), mul3(col, 0.84), KB, STILL, endTone, d0, true);
  FLK = g * 0.85; FLC = [lamp[0], lamp[1], lamp[2]]; FLC.side = -0.02;
  boxFace(o, 1, x0, d0, d1, y0, y1, s * 1.6, col, KB, STILL, sideTone, d0, true);
  FLK = g * 0.5 / 0.6; FLC = [lamp[0], lamp[1], lamp[2]]; FLC.side = 0.02;
  boxFace(o, 1, x1, d0, d1, y0, y1, s * 1.6, mul3(col, 0.6), KB, STILL, sideTone, d0, true);
  FLK = 0;
}
// An operator's cab: a painted box with a band of dark glass round its upper half.
const glassBand = (a, b) => (b > 0.42 && b < 0.9 ? 0.2 : 1);
function cab(o, x0, x1, d0, d1, y0, y1, s, c) {
  plate(o, 0, d0, x0, x1, y0, y1, s, s, mul3(c, 0.84), KB, STILL, glassBand);
  PSIDE = -1; plate(o, 1, x0, d0, d1, y0, y1, s, s, c, KB, STILL, glassBand);
  PSIDE = 1; plate(o, 1, x1, d0, d1, y0, y1, s, s, mul3(c, 0.6), KB, STILL, glassBand);
  PSIDE = 0;
  // by night (NL set: a machine at work) its windows are lit
  if (NL > 0) {
    const gy = y0 + (y1 - y0) * 0.66, gh = (y1 - y0) * 0.14;
    for (let k = 0; k < 3; k++) L(o, x0 + (x1 - x0) * (k + 0.5) / 3, gy, d0 - 0.05, (x1 - x0) / 3 * 0.6, gh, 0.04, WINDOW, 0.9);
    for (let k = 0; k < 2; k++) L(o, x0 - 0.05, gy, d0 + (d1 - d0) * (k + 0.5) / 2, 0.04, gh, (d1 - d0) / 2 * 0.6, WINDOW, 0.8);
  }
}

// ---------------------------------------------------------------------------------------------
// Containers
// ---------------------------------------------------------------------------------------------
// The splat radius for box faces at distance d (k > 1 when a chunk has to fit more).
const boxS = (out, d, k) => Math.max(0.06, 0.0032 * d * k * (out.detailK || 1) / Math.sqrt(out.density));
// The end of a box facing the line, at distance dd: a dark door end (two leaves, a seam, four
// locking bars) or a plain corrugated end; corner posts darker, the top rail catching the light.
let TD = false, TNU = 1, TRUST = 0;
function endTone(a, b, i) {
  let k = 1;
  if (a < 0.07 || a > 0.93) k = 0.62;
  else if (TD) {
    k = 0.62;
    const w = 0.5 / TNU + 0.012;
    if (Math.abs(a - 0.5) < w * 0.7) k = 0.38;
    else if (Math.abs(a - 0.2) < w || Math.abs(a - 0.38) < w || Math.abs(a - 0.62) < w || Math.abs(a - 0.8) < w) k = 0.86;
  } else k = (i & 1) ? 0.93 : 1.03;
  if (b > 0.93) k *= 1.24; else if (b < 0.06) k *= 0.5;
  else if (TRUST && b < 0.85 && ((i * 5 + TRUST) % 7) === 0) k *= 0.78;     // a rust streak
  return k;
}
let TTWO = false;
function sideTone(a, b, i) {
  let k = (i & 1) ? 0.92 : 1.03;
  if (a < 0.025 || a > 0.975 || (TTWO && Math.abs(a - 0.5) < 0.02)) k = 0.6;
  if (b > 0.93) k *= 1.24; else if (b < 0.06) k *= 0.5;
  else if (TRUST && b < 0.85 && ((i * 3 + TRUST) % 9) === 0) k *= 0.76;     // a rust streak
  return k;
}
// A box on a ship's deck, seen from abeam: the same, its rails less marked at this range.
function cargoTone(a, b, i) {
  let k = (i & 1) ? 0.95 : 1.02;
  if (a < 0.02 || a > 0.98) k = 0.55;
  if (b > 0.93) k *= 1.1; else if (b < 0.06) k *= 0.7;
  return k;
}
// A box's paint as weathered: some faded toward grey and paler, some darker.
function weather(c, f) {
  const g = (c[0] + c[1] + c[2]) / 3, w = 0.3 * f, k = 0.86 + 0.24 * f;
  return [(c[0] + (g - c[0]) * w) * k, (c[1] + (g - c[1]) * w) * k, (c[2] + (g - c[2]) * w) * k];
}
function boxEnd(o, x0, y0, dd, col, door, s, mv) {
  TD = door;
  const su = Math.min(s, 0.3);
  TNU = Math.max(1, Math.round(BOXW / (1.5 * su)));
  return boxFace(o, 0, dd, x0, x0 + BOXW, y0, y0 + TIER - 0.04, su, door ? col : mul3(col, 0.84), KB, mv, endTone, dd, true);
}
// The long side of a box, across the line at chunk-local x `xf`, from d0 for 12.19 m. Lit k (west
// face 1, east 0.6). A 40 ft slot may hold two 20 ft boxes (col2 for the far half).
function boxSide(o, xf, d0, y0, col, two, col2, k, s, mv) {
  TTWO = two;
  if (!two) return boxFace(o, 1, xf, d0, d0 + BOXL, y0, y0 + TIER - 0.04, s * 1.8, mul3(col, k), KB, mv, sideTone, d0);
  let n = boxFace(o, 1, xf, d0, d0 + BOXL / 2 - 0.05, y0, y0 + TIER - 0.04, s * 1.8, mul3(col, k), KB, mv, sideTone, d0);
  n += boxFace(o, 1, xf, d0 + BOXL / 2 + 0.05, d0 + BOXL, y0, y0 + TIER - 0.04, s * 1.8, mul3(col2, k), KB, mv, sideTone, d0);
  return n;
}
// How lit a place in the yard is at night: near a floodlight mast (masts stand in every other lane
// at MAST_D), fading away from it, never quite dark.
// The nearest floodlight mast to (wx, d): masts stand at i*P + 3 for even lanes i, at MAST_D, where
// the land reaches. {mx, r2, warm} (r2 Infinity when none is near).
function nearestMast(W, wx, d) {
  const i0 = Math.round(wx / (2 * P)) * 2;
  let best = { mx: i0 * P + 3, r2: Infinity, warm: false };
  for (let i = i0 - 2; i <= i0 + 2; i += 2) {
    const mx = i * P + 3, bz = basinAt(W, i * P);
    for (const md of MAST_D) {
      if (md + 6 >= bz) continue;
      const r2 = (wx - mx) * (wx - mx) + (d - md) * (d - md);
      if (r2 < best.r2) best = { mx, r2, warm: ((i / 2) & 1) === 1 };
    }
  }
  return best;
}
// How lit the ground is at night under the masts (0..1): a pool falling off over 30 to 50 m.
// The road lamps (lampRow, every 36 m) add their own smaller sodium pools on the two roads.
const SOD_LIT = [1.0, 0.72, 0.42];
function poolAt(W, wx, d) {
  const m = nearestMast(W, wx, d);
  const g = Math.exp(-m.r2 / (2 * 26 * 26));
  let gs = 0;
  for (const ld of [38.4, ROAD2[1] + 5.1]) {
    if (Math.abs(d - ld) > 30) continue;
    const lx = Math.round(wx / 36) * 36;
    if (ld > 100 && basinAt(W, lx) < ld + 2) continue;
    const r2 = (wx - lx) * (wx - lx) + (d - ld) * (d - ld);
    gs = Math.max(gs, 0.75 * Math.exp(-r2 / (2 * 11 * 11)));
  }
  const lm = m.warm ? LAMP_WARM : LAMP_COOL, w = gs / (g + gs + 1e-6);
  return { g: Math.min(1, g + gs), lamp: mix3(lm, SOD_LIT, w) };
}
// The stacks of one tier of one block. Draws the faces a passing train can see: each stack's end
// toward the line (where it stands above the stack in front of it), and its west and east sides
// where they stand above the neighbouring rows. counting: only count the splats.
function* stackRegion(o, ctx, W, B, reg, kS, Ls, surreal) {
  const H = B.reg[reg];
  if (!H) return;
  const d0 = reg ? T2 : T1, rows = B.rows, x0 = B.xl - ctx.x0;
  const tallK = surreal ? (ctx.dials.scale || 0) : 0;
  const pal = B.type === 'depot' ? DRAB : LIV;
  for (let row = 0; row < rows; row++) {
    const xa = x0 + row * ROWP, xb = xa + BOXW;
    if (xb < -2 || xa > ctx.length + 2) continue;
    const grp = hashInts(W.ws, 120, B.i, reg * 8 + row) & 7, mv = chorus(grp);
    // the dreamlike tower: this row's stacks go on up
    const tower = tallK > 0 && (hashInts(W.ws, 121, B.i, reg * 8 + row) % 1000) / 1000 < 0.12 * tallK ? 10 + (hashInts(W.ws, 122, B.i, row) % 22) : 0;
    for (let bay = 0; bay < NBR[reg]; bay++) {
      let h = H[row * NB + bay];
      if (!h) continue;
      if (tower && bay < 2) h += tower;
      const dn = d0 + bay * BAYP;
      const s = boxS(o, dn + 4, kS), sS = boxS(o, dn + 6, kS);
      const hp = bay ? H[row * NB + bay - 1] + (tower && bay - 1 < 2 ? tower : 0) : 0;
      const hw = row ? H[(row - 1) * NB + bay] : 0, he = row < rows - 1 ? H[(row + 1) * NB + bay] : 0;
      for (let t = 0; t < h; t++) {
        const y = DECK + t * TIER;
        const bx = boxAt(W, B, reg, row, bay, t);
        const col = weather(pal[bx.c], bx.fade), col2 = weather(pal[bx.c2], 1 - bx.fade);
        TRUST = bx.rust < 6 ? bx.rust + 1 : 0;
        const sur = t >= H[row * NB + bay];
        const W8 = (q) => (sur ? (x, yy, z, sx, sy, sz, r, g, b, op, qx, qy, qz, qw, kd, m) => q(x, yy, z, sx, sy, sz, r, g, b, op, qx, qy, qz, qw, kd === KIND.LIGHT ? kd : KIND.SURREAL, m) : q);
        // floodlit by night: the box's faces lit in its own colour, falling off away from the masts
        // (the end toward the line is the best lit: the masts stand on the line's side of the
        // first tier; of the long sides, the one turned toward the mast is lit, the other in shadow)
        const ms = Ls.on && t < 9 ? nearestMast(W, ctx.x0 + xa + BOXW / 2, dn) : null;
        const fl = ms ? (0.14 + 0.86 * Math.exp(-ms.r2 / (2 * 42 * 42))) * Ls.night : 0;
        const fk = fl > 0.05 ? 0.72 * fl : 0;
        const lamp = ms && ms.warm ? LAMP_WARM : LAMP_COOL;
        const wLit = ms && ms.mx < ctx.x0 + xa ? 0.62 : 0.16, eLit = ms && ms.mx > ctx.x0 + xb ? 0.62 : 0.16;
        const lc = fk ? lamp : null;
        // (FLK is set only while a face is drawn, never across a yield)
        // (each face built in one go and replayed with yields: drip)
        const door = bx.door, two = bx.two, ru = TRUST;
        if (t >= hp) yield* drip(o, (q) => { TRUST = ru; FLK = fk; FLC = lc; boxEnd(W8(q), xa, y, dn, col, door, s, mv); FLK = 0; });
        if (t >= hw) yield* drip(o, (q) => { TRUST = ru; FLK = fk * wLit; FLC = lc && [lc[0], lc[1], lc[2]]; if (lc) FLC.side = -0.02; boxSide(W8(q), xa, dn, y, col, two, col2, 1.0, sS, mv); FLK = 0; });
        if (t >= he) yield* drip(o, (q) => { TRUST = ru; FLK = fk * eLit / 0.58; FLC = lc && [lc[0], lc[1], lc[2]]; if (lc) FLC.side = 0.02; boxSide(W8(q), xb, dn, y, col, two, col2, 0.58, sS, mv); FLK = 0; });
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Machines of the yard
// ---------------------------------------------------------------------------------------------
// A rubber-tyred gantry over a block: two leg frames (one in each lane beside the block, the lorry
// lane under it on the east side), girders across at the top, a trolley with its cab and the
// spreader on its ropes. xw, xe: chunk-local x of the west and east leg lines; dc: the middle.
function rtg(o, xw, xe, dc, Ls, u, surreal) {
  NL = Ls.on ? 0.5 * Ls.night : 0;
  const H = 19.5, y0 = DECK, half = 3.6;
  const r = mr(o, dc, 0.7), c = C.rtg, cd = mul3(C.rtg, 0.62);
  for (const x of [xw, xe]) {
    const cs = x === xe ? cd : c;
    for (const dd of [dc - half, dc + half]) beam(o, x, y0 + 1.3, dd, x, y0 + H, dd, r, cs);
    beam(o, x, y0 + 1.0, dc - half - 1.4, x, y0 + 1.0, dc + half + 1.4, r * 1.2, cs);   // the sill beam
    beam(o, x, y0 + H - 3.2, dc - half, x, y0 + H - 0.4, dc - half + 2.4, r * 0.6, cs);  // knee braces
    beam(o, x, y0 + H - 3.2, dc + half, x, y0 + H - 0.4, dc + half - 2.4, r * 0.6, cs);
    for (const dd of [dc - half - 0.9, dc - half + 0.9, dc + half - 0.9, dc + half + 0.9]) o(x, y0 + 0.55, -dd, 0.3, 0.55, 0.55, C.tyre[0], C.tyre[1], C.tyre[2], 1, 0, 0, 0, 1, KIND.OTHER, STILL);
  }
  for (const dd of [dc - half, dc + half]) beam(o, xw - 0.8, y0 + H, dd, xe + 0.8, y0 + H, dd, r * 1.25, dd < dc ? c : cd);
  // the electrical house on the east frame
  boxSolid(o, xe - 1.6, xe + 1.6, dc - 2.2, dc + 2.2, y0 + H + 0.4, y0 + H + 2.4, Math.max(0.12, r), mix3(C.rtg, [0.5, 0.5, 0.5], 0.5));
  // the trolley, its cab and the spreader
  const tx = lerp(xw + 3, xe - 3, u);
  boxSolid(o, tx - 2, tx + 2, dc - 2.8, dc + 2.8, y0 + H - 0.3, y0 + H + 1.6, Math.max(0.12, r), mul3(C.rtg, 0.9));
  cab(o, tx + 1.2, tx + 2.8, dc - 1.6, dc - 0.2, y0 + H - 3, y0 + H - 0.6, Math.max(0.1, r * 0.6), [0.7, 0.7, 0.68]);
  const sy = y0 + 6 + 9 * ((u * 7.3) % 1);
  for (const dd of [dc - 3, dc + 3]) beam(o, tx, y0 + H - 0.4, dd, tx, sy + 0.3, dd, Math.max(0.03, r * 0.25), C.steelDark, KIND.WIRE);
  beam(o, tx, sy, dc - 6, tx, sy, dc + 6, r * 0.7, mul3(C.rtg, 0.8));
  if (Ls.on) {
    beacon(o, xe, y0 + H + 2.8, dc, AMBER, 0.14, 0.2, Math.round((o.ctx.x0 + xe) / 3));
    for (const dd of [dc - 2.5, dc + 2.5]) glowPoint(o, tx, y0 + H - 1, dd, FLOOD, 0.16, 0.15);
    L(o, tx, y0 + 0.15, dc, 7, 0.04, 9, FLOOD, 0.1 * Ls.night);
  }
  NL = 0;
}
// A flashing beacon: the lamp takes a chorus group (the beacons across the yard flash in turns on
// the hats); its halo takes none (a chorus splat is drawn opaque).
function beacon(o, x, y, d, c, r, halo, g) {
  L(o, x, y, d, r, r, r, c, 1, chorus(g & 7));
  if (halo > 0) L(o, x, y, d + 0.05, r * 4, r * 4, r * 1.5, c, halo);
}
// A wheel seen side on or end on: the tyre, and a pale hub on the side toward the line.
function wheel(o, x, y0, d, R, across) {
  o(x, y0 + R, -d, across ? R : R * 0.36, R, across ? R * 0.36 : R, C.tyre[0], C.tyre[1], C.tyre[2], 1, 0, 0, 0, 1, KIND.OTHER, STILL);
  if (across) o(x, y0 + R, -(d - R * 0.4), R * 0.4, R * 0.4, 0.04, 0.42, 0.42, 0.44, 1, 0, 0, 0, 1, KIND.OTHER, STILL);
}
// A straddle carrier: two side frames (four big tyres under a wheel beam, two legs, a top rail with
// knee braces), the machinery deck across the top in the fleet's blue with its handrail, the cab
// hung under the deck at the front, the yellow spreader on four chains inside (sometimes with a
// box). alongZ: it faces down a lane. (It was four thin legs with a box on one corner and its
// tyres lost behind the sill beam: a table, not a machine.) By night: the cab lit, a beacon
// flashing with the chorus, headlamps, and work lamps under the deck lighting the box.
function straddle(o, x, dc, alongZ, Ls, seed) {
  NL = Ls.on ? 0.5 * Ls.night : 0;
  const r0 = makeRng(seed);
  const H = 14.5, half = 2.7, hl = 4.6, y0 = DECK;
  const r = mr(o, dc, 0.5), c = C.straddle, a = C.straddleAcc;
  const s = Math.max(0.1, boxS(o, dc, 0.8));
  const P2 = (lx, ld) => (alongZ ? [x + lx, dc + ld] : [x + ld, dc + lx]);
  const box = (lx0, lx1, ld0, ld1, ya, yb, col) => {
    const [px, pd] = P2(lx0, ld0), [qx, qd] = P2(lx1, ld1);
    boxSolid(o, Math.min(px, qx), Math.max(px, qx), Math.min(pd, qd), Math.max(pd, qd), ya, yb, s, col);
  };
  // (the far frame first, in shade, so the near one's members lie over it)
  for (const sgn of [1, -1]) {
    const cs = sgn > 0 ? mul3(c, 0.62) : c, as = sgn > 0 ? mul3(a, 0.7) : a;
    const [ax, ad] = P2(sgn * half, -hl), [bx, bd] = P2(sgn * half, hl);
    const [ex, ed] = P2(sgn * half, -hl - 1.1), [fx, fd] = P2(sgn * half, hl + 1.1);
    for (const f of [-0.92, -0.42, 0.42, 0.92]) { const [wx, wd] = P2(sgn * half, f * hl); wheel(o, wx, y0, wd, 0.8, !alongZ); }
    beam(o, ex, y0 + 1.85, ed, fx, y0 + 1.85, fd, r * 1.6, as);          // the wheel beam, over the tyres
    beam(o, ax, y0 + 1.9, ad, ax, y0 + H, ad, r * 1.15, cs);
    beam(o, bx, y0 + 1.9, bd, bx, y0 + H, bd, r * 1.15, cs);
    beam(o, ax, y0 + H, ad, bx, y0 + H, bd, r, cs);
    const [k1x, k1d] = P2(sgn * half, -hl + 2.6), [k2x, k2d] = P2(sgn * half, hl - 2.6);
    beam(o, ax, y0 + H - 3, ad, k1x, y0 + H - 0.2, k1d, r * 0.6, cs);
    beam(o, bx, y0 + H - 3, bd, k2x, y0 + H - 0.2, k2d, r * 0.6, cs);
  }
  // the machinery deck: engine and hoist houses across the top, a handrail round them
  box(-half - 0.3, half + 0.3, -hl * 0.72, hl * 0.72, y0 + H + 0.1, y0 + H + 1.7, a);
  box(-half * 0.5, half * 0.5, -hl * 0.3, hl * 0.4, y0 + H + 1.7, y0 + H + 2.5, mix3(a, [0.5, 0.5, 0.5], 0.5));
  for (const f of [-1, 1]) { const [px, pd] = P2(-half, f * hl), [qx, qd] = P2(half, f * hl); beam(o, px, y0 + H + 0.3, pd, qx, y0 + H + 0.3, qd, r * 1.1, a); }
  for (const sgn of [-1, 1]) {
    const [px, pd] = P2(sgn * (half + 0.3), -hl * 0.95), [qx, qd] = P2(sgn * (half + 0.3), hl * 0.95);
    beam(o, px, y0 + H + 2.3, pd, qx, y0 + H + 2.3, qd, Math.max(0.05, r * 0.3), C.steelDark, KIND.WIRE);
    for (const f of [-0.95, 0, 0.95]) { const [tx, td] = P2(sgn * (half + 0.3), f * hl); beam(o, tx, y0 + H + 0.4, td, tx, y0 + H + 2.3, td, Math.max(0.05, r * 0.3), C.steelDark, KIND.WIRE); }
  }
  // the cab, hung under the deck at the front (the end toward the line when it faces down a lane)
  const [cx, cd] = P2(-half + 1.0, -hl - 0.7);
  cab(o, cx - 1.15, cx + 1.15, cd - 1.0, cd + 1.0, y0 + H - 2.7, y0 + H + 0.0, Math.max(0.1, r * 0.6), C.straddle);
  // the spreader on its chains, and a box in it now and then
  const sy = y0 + 3.2 + 6 * r0();
  if (r0() < 0.5) {
    const col = LIV[Math.floor(r0() * LIV.length)];
    if (alongZ) carriedBox(o, x - 1.22, x + 1.22, dc - 6.1, dc + 6.1, sy - 2.6, sy, col, Math.max(0.1, boxS(o, dc, 1)));
    else carriedBox(o, x - 6.1, x + 6.1, dc - 1.22, dc + 1.22, sy - 2.6, sy, col, Math.max(0.1, boxS(o, dc, 1)));
  }
  const yel = [0.78, 0.62, 0.1];
  for (const g of [-1, 1]) {
    const [s1x, s1d] = P2(g * 1.1, -hl * 1.3), [s2x, s2d] = P2(g * 1.1, hl * 1.3);
    beam(o, s1x, sy + 0.2, s1d, s2x, sy + 0.2, s2d, r * 0.7, g > 0 ? mul3(yel, 0.7) : yel);
    for (const f of [-0.6, 0.6]) { const [hx, hd] = P2(g * 1.1, f * hl); beam(o, hx, y0 + H, hd, hx, sy + 0.4, hd, Math.max(0.04, r * 0.25), C.steelDark, KIND.WIRE); }
  }
  for (const f of [-1.3, 1.3]) { const [px, pd] = P2(-1.1, f * hl), [qx, qd] = P2(1.1, f * hl); beam(o, px, sy + 0.2, pd, qx, sy + 0.2, qd, r * 0.7, yel); }
  if (Ls.on) {
    const [bx, bd] = P2(0, 0);
    beacon(o, bx, y0 + H + 2.9, bd, AMBER, 0.13, 0.18, seed);
    for (const sgn of [-1, 1]) { const [hx, hd] = P2(sgn * half, -hl - 1.3); glowPoint(o, hx, y0 + 2.3, hd, HEAD, 0.1, 0.14); }
    for (const f of [-0.5, 0.5]) { const [wx, wd] = P2(0, f * hl); glowPoint(o, wx, y0 + H - 0.3, wd, FLOOD, 0.13, 0.12); }
    L(o, bx, y0 + 0.15, bd, alongZ ? 4 : 7, 0.04, alongZ ? 7 : 4, FLOOD, 0.1 * Ls.night);
  }
  NL = 0;
}
// A reach stacker: a long body on big tyres, the cab, a boom up to the front, the spreader holding
// a box across. dirX: it faces +x or -x (along a road) or, with alongZ, down a lane.
function reachStacker(o, x, dc, alongZ, dir, Ls, seed) {
  NL = Ls.on ? 0.45 * Ls.night : 0;
  const r0 = makeRng(seed), y0 = DECK;
  const s = Math.max(0.1, boxS(o, dc, 0.9)), c = C.reach;
  const P2 = (lx, ld) => (alongZ ? [x + ld, dc + lx * dir] : [x + lx * dir, dc + ld]);
  // body: 9 m long, 3.6 wide, 2.6 high
  const [ax, ad] = P2(-4.5, -1.8), [bx, bd] = P2(4.5, 1.8);
  boxSolid(o, Math.min(ax, bx), Math.max(ax, bx), Math.min(ad, bd), Math.max(ad, bd), y0 + 0.9, y0 + 2.9, s, c);
  const [kx, kd] = P2(-3.6, 0);
  boxSolid(o, kx - 1.1, kx + 1.1, kd - 1.0, kd + 1.0, y0 + 0.9, y0 + 4.6, s, mix3(c, [0.3, 0.3, 0.3], 0.4));     // counterweight
  const [qx, qd] = P2(0.3, -1.2);
  cab(o, qx - 1.1, qx + 1.1, qd - 1.0, qd + 1.0, y0 + 2.9, y0 + 5.2, s, c);
  for (const f of [-3, 3]) for (const g of [-1.6, 1.6]) { const [wx, wd] = P2(f, g); o(wx, y0 + 0.75, -wd, 0.75, 0.75, 0.4, C.tyre[0], C.tyre[1], C.tyre[2], 1, 0, 0, 0, 1, KIND.OTHER, STILL); }
  // the boom, from the back of the body up past the front
  const lift = 0.35 + 0.5 * r0();
  const [b0x, b0d] = P2(-3, 0), [b1x, b1d] = P2(6.5, 0);
  const by = y0 + 3.4 + 7 + 6 * lift;
  beam(o, b0x, y0 + 3.4, b0d, b1x, by, b1d, mr(o, dc, 0.9), c);
  // the box on the spreader, across the boom
  if (r0() < 0.75) {
    const col = LIV[Math.floor(r0() * LIV.length)];
    const [sx, sd] = P2(7.4, 0);
    if (alongZ) carriedBox(o, sx - 6.1, sx + 6.1, sd - 1.22, sd + 1.22, by - 3.2, by - 0.6, col, s);
    else carriedBox(o, sx - 1.22, sx + 1.22, sd - 6.1, sd + 6.1, by - 3.2, by - 0.6, col, s);
  }
  if (Ls.on) {
    const [hx, hd] = P2(4.6, 0); glowPoint(o, hx, y0 + 2.2, hd, HEAD, 0.12, 0.15); beacon(o, qx, y0 + 5.5, qd, AMBER, 0.1, 0.18, seed);
    glowPoint(o, b1x, by + 0.3, b1d - 0.3, FLOOD, 0.16, 0.12);      // the work lamp at the boom's head
    L(o, b1x, y0 + 0.15, b1d, 6, 0.04, 6, LAMP_WARM, 0.12 * Ls.night);
  }
  NL = 0;
}
// A lorry standing with a box on its chassis: tractor unit and the box on a skeletal trailer,
// along z (in a lane under a gantry) or along x. The cab has its windscreen and side windows, a
// dark grille and bumper, a wind deflector and an exhaust stack; the tractor's wheels and the
// trailer's bogie have hubs; the box is a container like the stacks' (carriedBox: crisp edges,
// corrugation), not a plain slab. By night: headlamps, tail lamps, amber marker lamps along the
// trailer, the cab lit. (It was a pale windowless block against a brown block.)
function lorry(o, x, dc, alongZ, Ls, seed) {
  const r0 = makeRng(seed), y0 = DECK;
  const s = Math.max(0.08, boxS(o, dc, 0.9));
  const cabC = [[0.7, 0.7, 0.68], [0.56, 0.1, 0.08], [0.1, 0.2, 0.42], [0.7, 0.56, 0.12]][Math.floor(r0() * 4)];
  const col = LIV[Math.floor(r0() * LIV.length)];
  const dark = [0.09, 0.09, 0.1], lampR0 = Math.max(0.07, 0.0011 * dc);
  NL = Ls.on ? 0.35 * Ls.night : 0;
  if (alongZ) {
    // the cab faces the line: windscreen, grille, bumper
    const front = dc - 8.6;
    boxSolid(o, x - 1.25, x + 1.25, front, dc - 6.4, y0 + 0.9, y0 + 3.9, s, cabC);
    o(x, y0 + 3.0, -(front - 0.05), 1.0, 0.48, 0.03, C.cabGlass[0], C.cabGlass[1], C.cabGlass[2], 1, 0, 0, 0, 1, KB, STILL);
    o(x, y0 + 1.75, -(front - 0.05), 0.75, 0.42, 0.03, dark[0], dark[1], dark[2], 1, 0, 0, 0, 1, KB, STILL);
    o(x, y0 + 0.95, -(front - 0.08), 1.25, 0.2, 0.05, dark[0], dark[1], dark[2], 1, 0, 0, 0, 1, KB, STILL);
    o(x, y0 + 4.2, -(front + 0.9), 1.15, 0.34, 0.6, cabC[0] * 0.9, cabC[1] * 0.9, cabC[2] * 0.9, 1, 0, 0, 0, 1, KB, STILL);
    for (const g of [-1.42, 1.42]) o(x + g, y0 + 3.0, -(front - 0.1), 0.1, 0.22, 0.05, dark[0], dark[1], dark[2], 1, 0, 0, 0, 1, KB, STILL);     // mirrors
    beam(o, x - 1.0, y0 + 1.0, dc - 6.4, x - 1.0, y0 + 1.0, dc + 6.2, 0.14, C.steelDark);
    beam(o, x + 1.0, y0 + 1.0, dc - 6.4, x + 1.0, y0 + 1.0, dc + 6.2, 0.14, C.steelDark);
    if (r0() < 0.85) carriedBox(o, x - 1.22, x + 1.22, dc - 6.1, dc + 6.1, y0 + 1.3, y0 + 3.9, col, s);
    for (const f of [-7.6, -5.9, 3.6, 5.0]) for (const g of [-1.05, 1.05]) wheel(o, x + g, y0, dc + f, 0.52, false);
    if (Ls.on) {
      for (const g of [-0.95, 0.95]) glowPoint(o, x + g, y0 + 1.25, front - 0.15, HEAD, lampR0, 0.14);
      for (const g of [-0.7, 0, 0.7]) L(o, x + g, y0 + 4.0, front - 0.1, 0.05, 0.05, 0.05, AMBER, 0.9);
      L(o, x, y0 + 3.0, front - 0.1, 0.8, 0.3, 0.04, WINDOW, 0.35);
    }
  } else {
    const dir = r0() < 0.5 ? 1 : -1, cx = x + dir * 7.6, nose = cx + dir * 1.15, fd = dc - 1.25;
    boxSolid(o, cx - 1.15, cx + 1.15, fd, dc + 1.25, y0 + 0.9, y0 + 3.9, s, cabC);
    // the side toward the line: the door's window, the door's seam, the step
    for (const f of [-0.1, 0.5]) o(cx + dir * f, y0 + 3.08, -(fd - 0.05), 0.42, 0.36, 0.03, C.cabGlass[0], C.cabGlass[1], C.cabGlass[2], 1, 0, 0, 0, 1, KB, STILL);
    o(cx - dir * 0.22, y0 + 2.2, -(fd - 0.05), 0.03, 1.2, 0.03, cabC[0] * 0.5, cabC[1] * 0.5, cabC[2] * 0.5, 1, 0, 0, 0, 1, KB, STILL);
    o(cx, y0 + 0.95, -(fd - 0.06), 1.2, 0.16, 0.05, dark[0], dark[1], dark[2], 1, 0, 0, 0, 1, KB, STILL);
    // the windscreen and grille on the nose, the deflector on the roof, the exhaust behind the cab
    o(nose + dir * 0.03, y0 + 3.05, -dc, 0.03, 0.45, 1.05, C.cabGlass[0], C.cabGlass[1], C.cabGlass[2], 1, 0, 0, 0, 1, KB, STILL);
    o(nose + dir * 0.03, y0 + 1.7, -dc, 0.03, 0.45, 0.8, dark[0], dark[1], dark[2], 1, 0, 0, 0, 1, KB, STILL);
    o(cx - dir * 0.25, y0 + 4.22, -dc, 0.85, 0.34, 1.15, cabC[0] * 0.9, cabC[1] * 0.9, cabC[2] * 0.9, 1, 0, 0, 0, 1, KB, STILL);
    beam(o, cx - dir * 1.4, y0 + 1.4, fd + 0.3, cx - dir * 1.4, y0 + 4.5, fd + 0.3, 0.09, [0.5, 0.5, 0.52]);
    // the tractor's frame under the fifth wheel, the trailer's spine and its landing legs
    beam(o, cx - dir * 4.6, y0 + 1.0, dc - 1.0, cx - dir * 1.0, y0 + 1.0, dc - 1.0, 0.16, dark);
    beam(o, x - 6.4, y0 + 1.12, dc - 1.0, x + 6.4, y0 + 1.12, dc - 1.0, 0.13, C.steelDark);
    beam(o, x + dir * 2.6, y0 + 0.1, dc - 1.0, x + dir * 2.6, y0 + 1.0, dc - 1.0, 0.07, C.steelDark);
    if (r0() < 0.85) carriedBox(o, x - 6.1, x + 6.1, dc - 1.22, dc + 1.22, y0 + 1.3, y0 + 3.9, col, s);
    for (const f of [7.6, 4.6, 3.4]) wheel(o, x + dir * f, y0, dc - 1.05, 0.52, true);       // steer axle, drive bogie
    for (const f of [-3.3, -4.5, -5.7]) wheel(o, x + dir * f, y0, dc - 1.05, 0.5, true);      // the trailer's bogie
    if (Ls.on) {
      glowPoint(o, nose + dir * 0.1, y0 + 1.25, fd + 0.3, HEAD, lampR0, 0.14);
      glowPoint(o, x - dir * 6.45, y0 + 1.15, fd + 0.2, TAIL, lampR0 * 0.9, 0.14);
      for (const f of [-5, -2.5, 0, 2.5, 5]) L(o, x + f, y0 + 1.14, fd - 0.02, 0.06, 0.06, 0.05, AMBER, 0.9);
      L(o, cx + dir * 0.35, y0 + 3.05, fd - 0.08, 0.4, 0.3, 0.03, WINDOW, 0.3);
    }
  }
  NL = 0;
}
// A floodlight mast: a tapering pole, a ring of lamp boxes at the head. At night the lamps (in a row
// along x every other lane: MOVE.CHASE) and a pool of light on the paving under them.
function floodMast(o, x, d, Ls) {
  const H = 34, r = mr(o, d, 0.7);
  beam(o, x, DECK, d, x, DECK + H * 0.55, d, r * 1.2, C.galv);
  beam(o, x, DECK + H * 0.55, d, x, DECK + H, d, r * 0.85, C.galv);
  beam(o, x - 3.4, DECK + H + 0.4, d, x + 3.4, DECK + H + 0.4, d, r * 0.7, C.steel);
  for (let k = 0; k < 6; k++) {
    const lx = x - 2.9 + k * 1.16;
    o(lx, DECK + H + 1.05, -(d - 0.3), 0.42, 0.42, 0.18, 0.2, 0.2, 0.21, 1, 0, 0, 0, 1, KIND.MAST, STILL);
    if (Ls.on) {
      L(o, lx, DECK + H + 0.95, d - 0.6, 0.26, 0.22, 0.1, FLOOD, 1, MOVE.CHASE);
    }
  }
  if (Ls.on) {
    L(o, x, DECK + H + 1, d - 1, 3.6, 1.4, 1.2, FLOOD, 0.22, MOVE.CHASE);
    // (the pool on the paving is the ground's own: nearGround, poolAt)
  }
}
// A row of sodium road lamps along x (MOVE.CHASE): posts with an arm, the lamp, a pool on the road.
function lampRow(o, ctx, d, step, H, armDir, salt, Ls, W) {
  const first = Math.ceil((ctx.x0 - 3) / step), last = Math.floor((ctx.x0 + ctx.length + 3) / step);
  const r = mr(o, d, 0.22);
  for (let k = first; k <= last; k++) {
    const x = k * step - ctx.x0;
    if (W && basinAt(W, k * step) < d + 4) continue;
    beam(o, x, DECK, d, x, DECK + H, d, r, C.galv);
    beam(o, x, DECK + H, d, x, DECK + H + 0.3, d + armDir * 2, r * 0.8, C.galv);
    o(x, DECK + H + 0.2, -(d + armDir * 2.1), 0.12, 0.08, 0.3, 0.24, 0.24, 0.25, 1, 0, 0, 0, 1, KIND.MAST, STILL);
    if (Ls.on && (hashInts(salt, k) & 15) !== 0) {
      L(o, x, DECK + H + 0.05, d + armDir * 2.1, 0.2, 0.12, 0.2, SODIUM, 1, MOVE.CHASE);
      L(o, x, DECK + H, d + armDir * 2.1, 0.9, 0.6, 0.6, SODIUM, 0.16, MOVE.CHASE);
      // (its pool on the road is the ground's own: nearGround, poolAt)
    }
  }
}
// A building with a flat roof (workshop, office, gatehouse): faces, window bands, a roller door.
function building(o, x, d, w, dep, h, wall, Ls, seed, windows = true) {
  const r0 = makeRng(seed), s = Math.max(0.1, boxS(o, d, 1));
  const rows = Math.max(1, Math.floor(h / 3.2));
  const doorA = 0.15 + 0.5 * r0();
  const tone = (a, b) => {
    const yy = b * h;
    if (doorA && a > doorA && a < doorA + 0.18 && yy < 4.4) return 0.55;
    if (!windows) return 1;
    const fy = yy / 3.2, iy = fy - Math.floor(fy);
    if (yy > 1.2 && iy > 0.38 && iy < 0.72 && Math.floor(fy) < rows && ((a * w / 1.8) % 1) < 0.62) return 0.22;
    return b > 0.96 ? 0.7 : 1;
  };
  plate(o, 0, d - dep / 2, x - w / 2, x + w / 2, DECK, DECK + h, s, s, mul3(wall, 0.84), KB, STILL, tone);
  plate(o, 1, x - w / 2, d - dep / 2, d + dep / 2, DECK, DECK + h, s * 1.6, s, wall, KB, STILL, (a, b) => (b > 0.96 ? 0.7 : 1));
  plate(o, 1, x + w / 2, d - dep / 2, d + dep / 2, DECK, DECK + h, s * 1.6, s, mul3(wall, 0.58), KB, STILL, (a, b) => (b > 0.96 ? 0.7 : 1));
  if (Ls.on && windows) {
    const cols = Math.max(1, Math.floor(w / 1.8));
    for (let rr = 0; rr < rows; rr++) for (let k = 0; k < cols; k++) {
      if (r0() > 0.55) continue;
      L(o, x - w / 2 + (k + 0.31) * w / cols, DECK + rr * 3.2 + 1.75, d - dep / 2 - 0.1, 0.4, 0.42, 0.04, WINDOW, 0.85);
    }
    glowPoint(o, x - w / 2 + w * (doorA + 0.09), DECK + 4.9, d - dep / 2 - 0.4, WARMW, 0.14, 0.2);
  }
}

// ---------------------------------------------------------------------------------------------
// The near band: the terminal road, the yard
// ---------------------------------------------------------------------------------------------
// Traffic on the terminal roads (kit MOVE.TRAFFIC with bodies, as the motorway's): a lamp line per
// lane and a line of body markers per part. The shader runs lorries on lane 2 nearly half the time.
const BODY_K = 1.12;
const BODY_LINES = [[BODY.LOWER, 0.58, 0.3], [BODY.CABIN, 1.18, 0.24], [BODY.BOX, 1.65, 0.45], [BODY.BOX, 2.35, 0.45], [BODY.WHEEL, 0.28, 0.24], [BODY.BOX, 3.05, 0.45]];
function* traffic(ctx, out, lanes, nBody, W) {
  const st = 1.2 / Math.min(1, Math.sqrt(out.density));
  const first = Math.ceil(ctx.x0 / st), last = Math.floor((ctx.x0 + ctx.length - 1e-6) / st);
  const q = Q_ID;
  for (let g = first; g <= last; g++) {
    const x = g * st - ctx.x0;
    if (W && basinAt(W, ctx.x0 + x) < lanes[lanes.length - 1] + 4) continue;     // (the basin)
    for (let k = 0; k < lanes.length; k++) {
      const d = lanes[k], sameWay = k === 1;
      const col = sameWay ? TAIL : HEAD;
      out(x, DECK + (sameWay ? 0.75 : 0.62) * BODY_K, -d, st * 0.72, 0.09, 0.09, col[0], col[1], col[2], 0.05, 0, 0, 0, 1, KIND.LIGHT, MOVE.TRAFFIC_2);
      for (let p = 0; p < nBody; p++) {
        const B = BODY_LINES[p];
        trafficBody(out, x, DECK + B[1] * BODY_K, -(d + 0.1), st, B[2] * BODY_K, B[0], sameWay, 2, q);
      }
    }
    if (out.due()) yield;
  }
}
// What the paving is at (wx, d) in the near band, for the ground fill: 0 hidden under a stack (skip),
// otherwise sets G.c. Shadows of the stacks fall on the paving east of them and toward the line.
const G = { c: null, hidden: false };
function blockHeightAt(W, wx, d) {
  const i = Math.floor(wx / P), B = block(W, i);
  if (wx < B.xl || wx > B.xr) return 0;
  const reg = d >= T1 && d < T1F ? 0 : d >= T2 && d < T2F ? 1 : -1;
  if (reg < 0 || !B.reg[reg]) return 0;
  const row = Math.min(B.rows - 1, Math.floor((wx - B.xl) / ROWP)), bay = Math.min(NB - 1, Math.floor((d - (reg ? T2 : T1)) / BAYP));
  return B.reg[reg][row * NB + bay];
}
function* nearGround(ctx, out, W, n) {
  if (n <= 0) return;
  const Ls = lightState(ctx);
  const rng = ctx.rng, dn = 30, df = 300, p = 1.45, cover = 2.6;
  const a1 = 1 - p, A = Math.pow(dn, a1), Bq = Math.pow(df, a1), Z = (Bq - A) / a1, Lx = ctx.length;
  const want = n;
  let made = 0;
  for (let it = 0; it < want * 2.2 && made < want; it++) {
    const u = ((it % want) + rng()) / want;
    const d = Math.pow(A + u * (Bq - A), 1 / a1);
    const x = rng() * Lx, wx = ctx.x0 + x;
    if (blockHeightAt(W, wx, d) > 0) continue;
    const dens = (want * Math.pow(d, -p) / Z) / Lx;
    const r = clamp(Math.sqrt(cover / (Math.PI * dens)), 0.0016 * d, 0.05 * d);
    let c;
    const bz = basinAt(W, wx), qz = quayAt(W, wx);
    if (d > bz && !(d >= qz && d < qz + PIER)) {
      // the basin's water (or the harbour's, past the pier): still, a little lighter far off, glints
      let cw = mix3(C.water, C.waterFar, smooth(bz, 400, d));
      // (a glint lies over the reflections, drawn out along the water: the ripples that break them)
      const gl = rng() < 0.1;
      if (gl) cw = mix3(cw, C.glint, 0.3 + 0.25 * rng());
      const kw = 0.94 + 0.12 * rng();
      out(x, (d < qz ? LVB : LV) + (gl ? 0.07 : 0), -d, r * (gl ? 2.4 : 0.9 + 0.5 * rng()), r * 0.03, r * (gl ? 0.35 : 0.8), cw[0] * kw, cw[1] * kw, cw[2] * kw, gl ? 0.75 : 1, 0, 0, 0, 1, KIND.GROUND);
      made++;
      // by night a glint is one of the terminal's lamps broken on a ripple: a short bright dash
      // (a light, so the night's tint leaves it alone and it answers the kick with the rest), more
      // of them toward the lit pier and the ship. The painted glints go dark with the land, and
      // the basin was a plain black band.
      if (gl && Ls.on && d < qz && rng() < 0.3 + 0.7 * smooth(bz, qz, d)) {
        const lc = rng() < 0.6 ? FLOOD : SODIUM;
        out(x, LVB + 0.1, -d, r * 2, r * 0.03, r * 0.22, lc[0], lc[1], lc[2], (0.22 + 0.4 * rng()) * Ls.night, 0, 0, 0, 1, KIND.LIGHT);
        made++;
      }
      if (out.due()) yield;
      continue;
    }
    if (d > bz) {
      // the pier
      const cp = (d > qz + 28 && d < qz + 32) ? C.rail : C.paving, kp = 0.92 + 0.16 * rng();
      out(x, DECK + 0.02, -d, r * (0.85 + 0.4 * rng()), r * 0.06, r * 0.9, cp[0] * kp, cp[1] * kp, cp[2] * kp, 1, 0, 0, 0, 1, KIND.GROUND);
      made++;
      if (out.due()) yield;
      continue;
    }
    const road = (d > 30.5 && d < 39.4) || (d > ROAD2[0] - 6 && d < ROAD2[1] + 6) || (d > 232 && d < 244);
    const sect = sector(W, Math.floor(Math.floor(wx / P) / SECT));
    if (d > bz - 1.6) c = C.concrete;                      // the basin's edge
    else if (road) c = C.asphalt;
    else if (sect === 'rail' && d > 44 && d < 80) c = (noise1(wx * 0.9, 7) > 0.5 ? C.ballast : C.ballastDark);
    else c = ((Math.floor(wx / 6) + Math.floor(d / 6)) & 1) ? C.paving : C.pavingB;
    let k = 0.9 + 0.2 * rng();
    const k0 = k;
    // shadow: the sun is up to the left and behind the eye, so a stack of height h shades the paving
    // about h/2 east of it and h/2 toward the line
    const hb = blockHeightAt(W, wx - 4.5, d + 5.5);
    if (hb >= 2) k *= 0.56;
    if (d < 40 && blockHeightAt(W, wx - 3.5, d + 9) >= 3) k *= 0.6;
    const sx = r * (0.85 + 0.4 * rng());
    out(x, DECK + 0.02, -d, sx, r * 0.06, r * 0.9, c[0] * k, c[1] * k, c[2] * k, 1, 0, 0, 0, 1, KIND.GROUND);
    made++;
    // by night, under the masts: the paving lit (a light of the same shape over the splat, in the
    // paving's own colour at up to 0.7 of day), and dimly down the lanes
    if (Ls.on) {
      const pl = poolAt(W, wx, d), g = Ls.night * (0.1 + 0.6 * pl.g);
      const lc = g > 0.07 ? litOver([c[0] * k0 * g * pl.lamp[0], c[1] * k0 * g * pl.lamp[1], c[2] * k0 * g * pl.lamp[2]]) : null;
      if (lc) { out(x, DECK + 0.05, -d, sx, r * 0.06, r * 0.9, lc[0], lc[1], lc[2], lc[3], 0, 0, 0, 1, KIND.LIGHT); made++; }
    }
    if (out.due()) yield;
  }
}
// Markings: white lines along the lanes, yellow lines along the blocks, the roads' centre lines.
function* markings(ctx, out0, W, cells) {
  // (by night each marking under a mast gets its lit copy, so the lines show in the pools)
  const Ls = lightState(ctx);
  const out = !Ls.on ? out0 : Object.assign((x, y, z, sx, sy, sz, r, g, b, op, qx, qy, qz, qw, kd, mv) => {
    out0(x, y, z, sx, sy, sz, r, g, b, op, qx, qy, qz, qw, kd, mv);
    const pl = poolAt(W, ctx.x0 + x, -z), k = Ls.night * (0.1 + 0.6 * pl.g);
    const lc = k > 0.07 ? litOver([r * k * pl.lamp[0], g * k * pl.lamp[1], b * k * pl.lamp[2]]) : null;
    if (lc) out0(x, y + 0.02, z, sx, sy, sz, lc[0], lc[1], lc[2], lc[3], qx, qy, qz, qw, KIND.LIGHT, 0);
  }, { due: () => out0.due() });
  for (const { i } of cells) {
    const B = block(W, i);
    const lx = i * P - ctx.x0;                       // the lane's middle (cell boundary)
    const w = (dd) => Math.max(0.09, 0.0008 * dd);
    const bz = basinAt(W, (i + 0.5) * P);
    for (let d = 41; d < 244; d += 3) {
      if (d > T1F - 1 && d < T2 - 1) continue;
      if (d > bz - 3) break;
      if (((d / 3) | 0) % 2 === 0 && nearX(ctx, lx, 1)) out(lx, DECK + 0.04, -(d + 1.5), w(d), 0.02, 1.2, C.lineW[0], C.lineW[1], C.lineW[2], 1, 0, 0, 0, 1, KIND.GROUND);
      const yx = B.xl - ctx.x0 - 1.3;
      if (nearX(ctx, yx, 1) && (B.reg[0] || d > T2)) out(yx, DECK + 0.04, -(d + 1.5), w(d), 0.02, 1.9, C.lineY[0], C.lineY[1], C.lineY[2], 1, 0, 0, 0, 1, KIND.GROUND);
    }
    if (out.due()) yield;
  }
  // the perimeter road's centre line (dashed) and edge line
  for (let x = 0.75; x < ctx.length; x += 1.5) {
    if (((ctx.x0 + x) / 3 | 0) % 2 === 0) out(x, DECK + 0.04, -35, 0.6, 0.02, 0.09, C.lineW[0], C.lineW[1], C.lineW[2], 1, 0, 0, 0, 1, KIND.GROUND);
    out(x, DECK + 0.04, -39, 0.6, 0.02, 0.09, C.lineY[0], C.lineY[1], C.lineY[2], 1, 0, 0, 0, 1, KIND.GROUND);
    if (out.due()) yield;
  }
}
// The rail yard (rail sectors, in place of the first tier): six sidings with rakes of container
// wagons, under rail-mounted gantries.
const RAIL_D = [47, 52, 57, 62, 67, 72];
function* railYard(ctx, out, W, Ls, i0, i1, kS) {
  const o = withMove(out, STILL);
  const wx0 = i0 * P, wx1 = (i1 + 1) * P;
  const xa = Math.max(0, wx0 - ctx.x0), xb = Math.min(ctx.length, wx1 - ctx.x0);
  if (xb <= xa) return;
  // rails and sleepers
  for (const d of RAIL_D) {
    const rr = Math.max(0.05, 0.0009 * d);
    // (a yield inside each run: one siding is 640 splats over a whole chunk, and with what came
    // before it the band went 1040 splats without one)
    for (const g of [-0.72, 0.72]) for (let x = xa + 0.6; x < xb; x += 1.2) {
      o(x, DECK + 0.32, -(d + g), 0.75, rr, rr, C.rail[0], C.rail[1], C.rail[2], 1, 0, 0, 0, 1, KIND.GROUND);
      if (out.due()) yield;
    }
    for (let x = xa + 0.3; x < xb; x += Math.max(0.65, 0.012 * d)) {
      o(x, DECK + 0.18, -d, 0.12, 0.06, 1.3, C.sleeper[0] * 0.8, C.sleeper[1] * 0.8, C.sleeper[2] * 0.8, 1, 0, 0, 0, 1, KIND.GROUND);
      if (out.due()) yield;
    }
  }
  // wagons: 19.6 m each, a 40 ft box or two 20 ft, now and then empty
  const WL = 19.6;
  for (let t = 0; t < RAIL_D.length; t++) {
    const d = RAIL_D[t];
    if (noise1(t * 3.7 + 1.3, W.ws + 40 + i0) < 0.25) continue;     // an empty siding
    const k0 = Math.floor((wx0 + 10) / WL), k1 = Math.floor((wx1 - 10) / WL);
    for (let k = k0; k <= k1; k++) {
      const x = k * WL + WL / 2 - ctx.x0;
      if (!nearX(ctx, x, WL / 2)) continue;
      const h = hashInts(W.ws, 140, t, k);
      if ((h & 15) < 2) continue;      // a gap in the rake
      yield* drip(o, (o) => {
        const s = boxS(out, d, kS);
        beam(o, x - 9.2, DECK + 1.25, d - 1.1, x + 9.2, DECK + 1.25, d - 1.1, 0.22, C.wagon, KB);
        for (const f of [-7.2, 7.2]) o(x + f, DECK + 0.75, -(d - 0.9), 1.3, 0.45, 0.3, C.tyre[0], C.tyre[1], C.tyre[2], 1, 0, 0, 0, 1, KB, STILL);
        if (((h >>> 4) & 7) === 0) return;
        const c1 = LIV[(h >>> 8) % LIV.length], c2 = LIV[(h >>> 16) % LIV.length];
        const two = ((h >>> 12) & 3) === 0;
        const yb = DECK + 1.5; TD = false; TRUST = 0;
        if (two) {
          for (const [xa2, cc] of [[x - 6.15, c1], [x + 0.05, c2]]) {
            boxFace(o, 0, d - 1.22, xa2, xa2 + 6.06, yb, yb + TIER, s * 1.6, mul3(cc, 0.84), KB, STILL, sideTone, d - 1.22);
            boxFace(o, 1, xa2, d - 1.22, d + 1.22, yb, yb + TIER, s, cc, KB, STILL, endTone, d);
            boxFace(o, 1, xa2 + 6.06, d - 1.22, d + 1.22, yb, yb + TIER, s, mul3(cc, 0.58), KB, STILL, endTone, d);
          }
        } else {
          TTWO = false;
          boxFace(o, 0, d - 1.22, x - 6.1, x + 6.1, yb, yb + TIER, s * 1.6, mul3(c1, 0.84), KB, STILL, sideTone, d - 1.22);
          boxFace(o, 1, x - 6.1, d - 1.22, d + 1.22, yb, yb + TIER, s, c1, KB, STILL, endTone, d);
          boxFace(o, 1, x + 6.1, d - 1.22, d + 1.22, yb, yb + TIER, s, mul3(c1, 0.58), KB, STILL, endTone, d);
        }
        if (Ls.on) L(out, x, yb + 1.3, d - 1.3, 4, 0.8, 0.05, LIVLIT[(h >>> 8) % LIV.length], 0.16 * Ls.night);
      });
    }
  }
  // rail-mounted gantries: legs on rails either side of the sidings, a portal toward the line
  const nG = 1 + (hashInts(W.ws, 141, i0) & 1);
  for (let g = 0; g < nG; g++) {
    const gx = wx0 + (g + 0.3 + 0.4 * ((hashInts(W.ws, 142, i0, g) & 255) / 255)) * (wx1 - wx0) / nG - ctx.x0;
    if (!nearX(ctx, gx, 14)) continue;
    const H = 24, r = mr(out, 60, 0.8), c = [0.72, 0.72, 0.7], cd = mul3(c, 0.62), y0 = DECK;
    // (through drip(): a gantry was up to two thousand splats in one slice)
    yield* drip(o, (o) => {
    NL = Ls.on ? 0.5 * Ls.night : 0;
    for (const d of [42.5, 77.5]) {
      for (const lx of [-7, 7]) beam(o, gx + lx, y0 + 1.4, d, gx + lx * 0.7, y0 + H, d, r, lx > 0 ? cd : c);
      beam(o, gx - 8, y0 + 1.1, d, gx + 8, y0 + 1.1, d, r * 1.2, c);
      beam(o, gx - 5.5, y0 + H, d, gx + 5.5, y0 + H, d, r * 1.4, d < 60 ? c : cd);
    }
    for (const lx of [-4.5, 4.5]) beam(o, gx + lx, y0 + H + 0.3, 34, gx + lx, y0 + H + 0.3, 86, r * 1.4, lx < 0 ? c : cd);
    const td = 48 + 20 * ((hashInts(W.ws, 143, i0, g) & 255) / 255);
    boxSolid(o, gx - 3.5, gx + 3.5, td - 2.5, td + 2.5, y0 + H + 0.8, y0 + H + 3, Math.max(0.15, r), mul3(c, 0.85));
    cab(o, gx - 1, gx + 1, td - 3.6, td - 2.5, y0 + H - 2.4, y0 + H + 0.4, Math.max(0.12, r * 0.6), mul3(c, 0.9));
    const sy = y0 + 7 + 8 * ((hashInts(W.ws, 144, i0, g) & 255) / 255);
    for (const lx of [-1.5, 1.5]) beam(o, gx + lx, y0 + H, td, gx + lx, sy, td, 0.05, C.steelDark, KIND.WIRE);
    beam(o, gx - 6, sy, td, gx + 6, sy, td, r * 0.7, C.rtg);
    if (Ls.on) {
      beacon(out, gx, y0 + H + 3.4, td, AMBER, 0.14, 0.2, i0 + g * 3);
      for (const lx of [-5, 5]) glowPoint(out, gx + lx, y0 + H - 0.6, 42.5, FLOOD, 0.18, 0.16);
      L(out, gx, y0 + 0.2, 60, 9, 0.04, 22, FLOOD, 0.1 * Ls.night);
    }
    NL = 0;
    });
    if (out.due()) yield;
  }
}
// The basin's near edge (open stretches): bollards along it, a lamp now and then.
function* basinEdge(ctx, out, W, Ls) {
  const o = withMove(out, STILL);
  for (let wx = Math.ceil(ctx.x0 / 18) * 18; wx < ctx.x0 + ctx.length; wx += 18) {
    const bz = basinAt(W, wx);
    if (bz > 280) continue;
    const x = wx - ctx.x0;
    o(x, DECK + 0.35, -(bz - 0.9), 0.22, 0.35, 0.22, 0.12, 0.12, 0.13, 1, 0, 0, 0, 1, KB, STILL);
    if ((Math.round(wx / 18) & 3) === 0) {
      beam(o, x, DECK, bz - 3, x, DECK + 9, bz - 3, mr(o, bz, 0.22), C.galv);
      if (Ls.on) {
        L(o, x, DECK + 9.1, bz - 3, 0.2, 0.12, 0.2, SODIUM, 1, MOVE.CHASE);
        L(o, x, DECK + 9, bz - 3, 0.9, 0.6, 0.6, SODIUM, 0.16, MOVE.CHASE);
      }
    }
    if (out.due()) yield;
  }
}
// Gulls about the yard (bursts of wing-beats), within 120 m of the line. A herring gull as drawn
// (k 2.4: span 3.5 m, as before): white head, body and tail, long narrow grey wings drawn up with
// black tips, a yellow bill. (It was one white body splat as long as the span, no head or tail,
// under two short grey sticks.)
const GULL_FLY = { chord: 0.22, sweep: 0.2, tail: 'wedge', pose: 'up', up: 0.5, body: [0.8, 0.8, 0.79], bill: [0.8, 0.68, 0.12], billL: 0.07, wing: [0.56, 0.58, 0.62], hand: [0.5, 0.52, 0.56], tip: [0.07, 0.07, 0.08], tailC: [0.78, 0.78, 0.77] };
function gull(out, x, y, d, dir, k = 2.4) {
  flier(out, x, y, -d, dir, { ...GULL_FLY, span: 1.46 * k, len: 0.6 * k }, FLIGHT.BURST);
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
function* gulls(ctx, out, W) {
  for (const { i } of cellsAround(ctx, FLY_CELL, 30)) {
    const fc = flightCell(i * FLY_CELL);
    const r = makeRng(hashInts(W.ws, 160, i));
    if (r() > 0.22) continue;
    const x = fc.wx - ctx.x0;
    if (x < -14 || x > ctx.length + 14) continue;
    const n = 1 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      const d = 40 + 70 * r(), y = 14 + 18 * r();
      gull(out, x + (r() - 0.5) * 16, y, d, fc.dir);
    }
    if (out.due()) yield;
  }
}
// Dreamlike: a row of containers floating end to end over the yard.
function* floatingRow(ctx, out, W) {
  const topo = ctx.dials.topology || 0;
  if (topo < 0.2) return;
  for (const { i } of cellsAround(ctx, 900, 120)) {
    const r = makeRng(hashInts(W.ws, 170, i));
    if (r() > 0.4 + 0.5 * topo) continue;
    const wx = (i + 0.2 + 0.4 * r()) * 900, d = 70 + 120 * r(), y = 26 + 14 * r(), n = 8 + Math.floor(r() * 14);
    const o = (x, yy, z, sx, sy, sz, rr, g, b, op, qx, qy, qz, qw, kd, m) => out(x, yy, z, sx, sy, sz, rr, g, b, op, qx, qy, qz, qw, KIND.SURREAL, SOLID);
    o.due = out.due; o.density = out.density;
    for (let k = 0; k < n; k++) {
      const x = wx + k * 12.6 - ctx.x0;
      if (!nearX(ctx, x, 7)) continue;
      const col = LIV[hashInts(W.ws, 171, i, k) % LIV.length];
      const s = boxS(out, d, 1);
      const yy = y + 1.6 * Math.sin(k * 0.7 + i);
      plate(o, 0, d - 1.22, x - 6.1, x + 6.1, yy, yy + TIER, s * 1.6, s * 1.3, mul3(col, 0.84), KIND.SURREAL, SOLID, sideTone);
      plate(o, 1, x - 6.1, d - 1.22, d + 1.22, yy, yy + TIER, s, s * 1.3, col, KIND.SURREAL, SOLID, endTone);
      plate(o, 1, x + 6.1, d - 1.22, d + 1.22, yy, yy + TIER, s, s * 1.3, mul3(col, 0.58), KIND.SURREAL, SOLID, endTone);
      // the underside, seen from below
      plate(o, 0, d, x - 6.1, x + 6.1, yy - 0.02, yy + 0.02, s * 1.6, 0.02, mul3(col, 0.4), KIND.SURREAL, SOLID);
      if (out.due()) yield;
    }
  }
}

// A band's props are sized to fit: run once into a counting emitter (no prop pass touches ctx.rng,
// so the dry run changes nothing), and if they would take more than `frac` of the count, coarsen
// every splat size (out.detailK) until they fit. Nothing is dropped and no band has a fixed cost.
// (The first estimate falls short where much of the count does not shrink with the splat size:
// by night, with a lit copy over every face, a full yard came out at 0.86 of the count and more,
// the hard stop cut in, and whatever is drawn last was dropped: the road lamps, the basin's edge,
// the quay's cranes and ship, the gulls. So where the first estimate may not get under the hard
// stop (cap, as a share of the count) it is tried in a second dry run; the two counts give the
// part that does not shrink (n = F + S / K^1.2 fits the counts closely), and K is solved to land
// just under the stop. A chunk the first estimate fits is sized exactly as before, in one run.)
function fitK(ctx, props, frac, opts, cap = 0.8) {
  const run = (K) => { const dry = makeOut(ctx, () => {}, { ...opts, detailK: K }); const g = props(dry); while (!g.next().done); return dry.n; };
  const allow = frac * ctx.count, n1 = run(1);
  if (n1 <= allow) return 1;
  const K1 = Math.pow(n1 / allow, 0.62) * 1.04, top = 0.95 * cap * ctx.count;
  if (n1 * (0.45 + 0.55 * Math.pow(K1, -1.2)) < top) return K1;
  const n2 = run(K1);
  if (n2 <= top) return K1;
  const S = (n1 - n2) / (1 - Math.pow(K1, -1.2)), F = n1 - S;
  return top > F + S / 40 ? Math.max(K1, Math.pow(S / (top - F), 1 / 1.2)) : 4;
}
function* near(ctx, emit) {
  const W = world(ctx), Ls = lightState(ctx);
  const cells = [...cellsAround(ctx, P, 30)];
  const props = (o) => nearProps(ctx, o, W, Ls, cells);
  const out = makeOut(ctx, emit, { detailK: fitK(ctx, props, 0.62, undefined, 0.86) });
  out.limit = ctx.count * 0.86;
  yield* props(out);
  out.limit = Infinity;
  yield* nearGround(ctx, out, W, out.left());
}
function* nearProps(ctx, out, W, Ls, cells) {
  const kS = 1;
  yield* traffic(ctx, out, ROAD1, out.density < 0.7 ? 4 : 6);
  yield* traffic(ctx, out, ROAD2, out.density < 0.7 ? 3 : 4, W);
  yield* markings(ctx, out, W, cells);
  const so = out;
  // road lamps (night) along the perimeter road and the cross road, the basin's edge, the quay
  // where it is in this band, the gulls. These come before the yard: at the lower budgets a full
  // yard by night does not fit its share however coarse (much of it does not shrink), the hard
  // stop cuts off whatever is drawn last, and that was these: now it is the second tier's boxes.
  // (through drip(): a row is seven posts of up to a hundred splats, 780 in one slice)
  yield* drip(withMove(out, STILL), (q) => lampRow(q, ctx, 40.5, 36, 10, -1, W.ws + 1, Ls));
  yield* drip(withMove(out, STILL), (q) => lampRow(q, ctx, ROAD2[1] + 3, 36, 10, 1, W.ws + 2, Ls, W));
  yield* basinEdge(ctx, out, W, Ls);
  yield* quay(ctx, out, W, Ls, 0, 300, 0);
  yield* gulls(ctx, out, W);
  // sectors in view: rail yards
  const secs = new Set(cells.map((c) => Math.floor(c.i / SECT)));
  for (const s of secs) if (sector(W, s) === 'rail') yield* railYard(ctx, out, W, Ls, s * SECT, s * SECT + SECT - 1, kS);
  // (the first tier of stacks, then the machines and masts, then the second tier, which stands
  // behind the first and is mostly hidden by it: so that is what the hard stop cuts into)
  for (const { i } of cells) yield* stackRegion(so, ctx, W, block(W, i), 0, kS, Ls, true);
  for (const { i } of cells) {
    const B = block(W, i);
    const o = withMove(out, STILL);
    // gantries over the blocks
    for (let reg = 0; reg < 2; reg++) {
      const R = B.rtg[reg];
      if (!R) continue;
      const xw = B.xl - 1.8 - ctx.x0, xe = B.xr + 7.2 - ctx.x0;
      if (!nearX(ctx, (xw + xe) / 2, 16)) continue;
      yield* drip(o, (q) => rtg(q, xw, xe, R.d, Ls, R.u, true));
      if (R.u < 0.6) yield* drip(o, (q) => lorry(q, xe - 3.6, R.d + (R.u - 0.3) * 8, true, Ls, hashInts(W.ws, 150, i, reg)));
      if (out.due()) yield;
    }
    // what stands in the lane west of this block
    const lx = i * P - ctx.x0;
    const lr = makeRng(hashInts(W.ws, 151, i));
    if (nearX(ctx, lx, 14)) yield* drip(o, (o) => {
      const u = lr(), bz = basinAt(W, i * P);
      if (B.type === 'yard') {
        if (u < 0.3) straddle(o, lx + (lr() - 0.5) * 6, T1 + 12 + lr() * 46, true, Ls, hashInts(W.ws, 152, i));
      } else if (B.type === 'open') {
        if (u < 0.45 && bz > 72) straddle(o, lx + (lr() - 0.5) * 6, 50 + lr() * Math.min(36, bz - 62), true, Ls, hashInts(W.ws, 153, i));
      } else if (B.type === 'depot') {
        if (u < 0.5) reachStacker(o, lx + (lr() - 0.5) * 8, T1 + 8 + lr() * 46, true, 1, Ls, hashInts(W.ws, 154, i));
      }
      const ld = 162 + lr() * 50;
      if (lr() < 0.25 && ld + 10 < bz) lorry(o, lx + 3 + lr() * 4, ld, true, Ls, hashInts(W.ws, 155, i));
      // floodlight masts every other lane
      if ((i & 1) === 0) for (const md of MAST_D) if (md + 6 < bz) floodMast(o, lx + 3, md, Ls);
    });
    // open hardstanding: parked straddle carriers in a row, a workshop, a gatehouse
    if (B.type === 'open' && basinAt(W, B.cx) > 90) {
      const cx = B.cx - ctx.x0;
      if (nearX(ctx, cx, 30)) {
        const u = lr();
        if (u < 0.12) yield* drip(o, (q) => building(q, cx, 60, 34, 16, 8 + 4 * lr(), [0.58, 0.58, 0.56], Ls, hashInts(W.ws, 156, i)));
        else if (u < 0.55) for (let k = 0; k < 3; k++) yield* drip(o, (q) => straddle(q, cx - 10 + k * 10, 58 + lr() * 4, true, Ls, hashInts(W.ws, 157, i, k)));
        else if (u < 0.8) yield* drip(o, (q) => lorry(q, cx, 66, false, Ls, hashInts(W.ws, 158, i)));
        if (out.due()) yield;
      }
    }
  }
  for (const { i } of cells) yield* stackRegion(so, ctx, W, block(W, i), 1, kS, Ls, true);
  yield* floatingRow(ctx, out, W);
}

// ---------------------------------------------------------------------------------------------
// The mid band: the quay, its cranes and ships, the harbour, the far side
// ---------------------------------------------------------------------------------------------
// A ship-to-shore crane at chunk-local x on the quay dq, seen from the land side: four portal legs,
// the girders along d from the backreach (toward us) out over the water, the boom lowered over a
// ship or raised, the A-frame and its stays, the machinery house, trolley and spreader. side: +1
// for our quay (the boom points away), -1 for the far side's (it points toward us).
function stsCrane(o, x, dq, up, col, Ls, side, t, carryHouse, ctx) {
  NL = Ls.on ? 0.42 * Ls.night : 0;
  const y0 = DECK, r = mr(o, dq, 1.1), c = col, cd = mul3(col, 0.62);
  const dL = dq - side * 30, dW = dq - side * 2;     // landside and waterside legs
  const gw = 8.5, bY = y0 + 46, top = y0 + 78;
  for (const dd of [dL, dW]) {
    for (const lx of [-gw, gw]) beam(o, x + lx, y0 + 1.5, dd, x + lx * 0.85, bY, dd, r, lx > 0 ? cd : c);
    beam(o, x - gw, y0 + 14, dd, x + gw, y0 + 14, dd, r, c);
    beam(o, x - gw * 0.85, bY - 2, dd, x + gw * 0.85, bY - 2, dd, r * 1.2, c);
    beam(o, x - gw - 1.5, y0 + 1.2, dd, x + gw + 1.5, y0 + 1.2, dd, r * 1.1, c);   // the sill and its bogies
  }
  for (const lx of [-gw, gw]) beam(o, x + lx * 0.92, y0 + 30, dL, x + lx * 0.92, y0 + 30, dW, r * 0.8, lx > 0 ? cd : c);
  // girders: from the backreach end over the landside leg out to the hinge at the waterside
  const back = dL - side * 24, hinge = dW - side * 1;
  for (const lx of [-2.6, 2.6]) beam(o, x + lx, bY, back, x + lx, bY, hinge, r * 1.15, lx > 0 ? cd : c);
  // the boom out over the water
  const reach = 62;
  const tipD = up ? hinge + side * reach * 0.17 : hinge + side * reach, tipY = up ? bY + reach * 0.98 : bY;
  for (const lx of [-2.6, 2.6]) beam(o, x + lx, bY, hinge, x + lx, tipY, tipD, r * 1.1, lx > 0 ? cd : c);
  // the A-frame
  const apD = (dL + dW) / 2;
  for (const lx of [-2.6, 2.6]) { beam(o, x + lx, bY, dL, x + lx * 0.6, top, apD, r, c); beam(o, x + lx, bY, dW, x + lx * 0.6, top, apD, r, c); }
  beam(o, x - 1.6, top, apD, x + 1.6, top, apD, r, c);
  // stays: forestay to the boom's tip, backstay to the backreach
  beam(o, x, top, apD, x, tipY, tipD, Math.max(0.05, r * 0.35), C.steelDark, KIND.WIRE);
  beam(o, x, top, apD, x, bY, back, Math.max(0.05, r * 0.35), C.steelDark, KIND.WIRE);
  // machinery house on the backreach, the trolley and cab
  const sb = Math.max(r * 1.2, detail(o, dq, 0.9));
  boxSolid(o, x - 4, x + 4, Math.min(back, back + side * 14), Math.max(back, back + side * 14), bY + 1, bY + 6, sb, mix3(col, [0.7, 0.7, 0.68], 0.55));
  const trD = up ? lerp(dL, dW, 0.5) : lerp(dW, tipD, 0.2 + 0.6 * t);
  boxSolid(o, x - 2.6, x + 2.6, trD - 3, trD + 3, bY - 2.5, bY - 0.4, sb * 0.8, mul3(col, 0.8));
  cab(o, x - 1.2, x + 1.2, trD - 1.5, trD + 1.5, bY - 5, bY - 2.5, sb * 0.6, [0.7, 0.7, 0.68]);
  const sY = up ? bY - 8 : y0 + 12 + 26 * t;
  for (const lx of [-1, 1]) beam(o, x + lx, bY - 2.5, trD, x + lx, sY, trD, Math.max(0.05, r * 0.3), C.steelDark, KIND.WIRE);
  beam(o, x - 6.2, sY, trD, x + 6.2, sY, trD, r * 0.9, C.rtg);
  if (carryHouse) {
    // dreamlike: a house hanging from the spreader
    const ho = (xx, yy, z, sx, sy, sz, rr, g, b, op, qx, qy, qz, qw, kd, m) => o(xx, yy, z, sx, sy, sz, rr, g, b, op, qx, qy, qz, qw, kd === KIND.LIGHT ? kd : KIND.SURREAL, m);
    ho.due = o.due; ho.density = o.density; ho.ctx = ctx; ho.left = o.left; ho.detailK = o.detailK; ho.q = (xx, yy, z, sx, sy, sz, cc, op, q, kd) => ho(xx, yy, z, sx, sy, sz, cc[0], cc[1], cc[2], op, q ? q[0] : 0, q ? q[1] : 0, q ? q[2] : 0, q ? q[3] : 1, kd);
    const gen = house(ctx, ho, x, trD, { w: 9, depth: 7, h: 5.5, y: sY - 10, wall: [0.62, 0.54, 0.44], roof: [0.4, 0.18, 0.12], rng: makeRng(hashInts(Math.floor(x), 9)), s: Math.max(0.4, r) });
    while (!gen.next().done);
    for (const lx of [-3, 3]) beam(o, x + lx, sY, trD, x + lx * 1.4, sY - 10 + 5.5 + 3, trD, Math.max(0.05, r * 0.3), C.steelDark, KIND.SURREAL);
  }
  // aircraft lights (always, small by day), and by night the boom's floods
  const ar = lampR(dq) * (Ls.on ? 1.3 : 0.9);
  // (the red lamps at the apex and the boom's tip blink in turns along the row of cranes: a
  // chorus group to each crane, the tip a half-turn after the apex)
  const cg = Math.round((o.ctx.x0 + x) / 30);
  beacon(o, x, top + 1.2, apD, RED, ar, Ls.on ? 0.15 : 0, cg);
  beacon(o, x, tipY + 1, tipD, RED, ar, Ls.on ? 0.15 : 0, cg + 4);
  if (Ls.on) {
    for (let k = 1; k <= 5; k++) {
      const f = k / 6;
      glowPoint(o, x + 3.2, lerp(bY, tipY, f) - 1, lerp(hinge, tipD, f), k & 1 ? FLOOD : SODIUM, Math.max(0.24, lampR(dq) * 1.2), 0.14);
    }
    for (const dd of [dL, dW]) glowPoint(o, x, y0 + 14.5, dd, FLOOD, lampR(dq) * 0.7, 0.1);
    L(o, x, y0 + 0.3, dq - side * 15, 16, 0.08, 18, FLOOD, 0.08 * Ls.night);
  }
  NL = 0;
}
// A container ship broadside on at distance dn (her side toward the line), bow toward +x (dir 1) or
// -x: the hull, a red boot-topping, deck cargo bay by bay (each box a face), the white bridge block
// with window bands, the funnel in company colours with its smoke. Everything STILL but the smoke.
function* ship(ctx, out, x, dn, S, Ls, k = 1) {
  const o = withMove(out, STILL), r0 = makeRng(S.seed);
  const len = S.len, dir = S.dir, beamW = S.beam;
  if (!nearX(ctx, x, len / 2 + 30)) return;
  const s = Math.max(0.25, detail(out, dn, 1.1) * k), hull = HULLS[S.hull];
  const free = 11 + 3 * r0(), y0 = S.basin ? LVB : LV;
  const xs = x - len / 2, xe = x + len / 2;
  // the hull's side: rising at the bow, with the boot-topping at the waterline
  const bowX = dir > 0 ? xe : xs, sternX = dir > 0 ? xs : xe;
  const hullTone = (a, b) => {
    const f = dir > 0 ? a : 1 - a;          // 0 stern .. 1 bow
    const yy = b * free;
    if (f > 0.955 && yy < (f - 0.955) / 0.045 * free * 0.9) return 0;     // the raked stem
    return yy < 1.6 ? 0.9 : b > 0.93 ? 1.2 : 1;
  };
  FLK = Ls.on ? 0.3 * Ls.night : 0; FLC = LAMP_WARM;
  const hn = boxFace(o, 0, dn, xs, xe, y0, y0 + free, s * 1.5, hull, KB, STILL, hullTone, dn);
  FLK = 0;
  // (the boot-topping, over the side's foot)
  plate(o, 0, dn - 0.1, xs + 2, xe - 8, y0 - 0.2, y0 + 1.5, s * 1.5, Math.min(s, 0.8), C.boot, KB, STILL);
  // the forecastle: the side carried up forward, its bulwark's top edge pale
  const fx0 = dir > 0 ? xe - len * 0.12 : xs + 1, fx1 = dir > 0 ? xe - 1 : xs + len * 0.12;
  boxFace(o, 0, dn, fx0, fx1, y0 + free - 0.2, y0 + free + 3, s * 1.2, hull, KB, STILL, (a2, b2) => (b2 > 0.9 ? 1.2 : 1), dn);
  // the stern's transom
  plate(o, 1, sternX, dn, dn + beamW, y0 + 1, y0 + free + 1, s * 1.4, s, mul3(hull, dir > 0 ? 1 : 0.6), KB, STILL);
  if (out.due()) yield;
  // the bridge block, aft (a quarter from the stern), and the funnel behind it
  const bx = sternX + dir * len * 0.17, bw = 15, bh = 24 + 4 * r0(), dy = y0 + free;
  const winTone = (a, b) => { const yy = b * bh; const iy = (yy / 2.8) % 1; return yy > 2 && iy > 0.45 && iy < 0.78 ? 0.18 : 1; };
  plate(o, 0, dn + 2, bx - bw / 2, bx + bw / 2, dy, dy + bh, s, s, mul3(C.superW, 0.86), KB, STILL, winTone);
  plate(o, 1, bx - bw / 2, dn + 2, dn + beamW - 2, dy, dy + bh, s * 1.6, s, C.superW, KB, STILL, winTone);
  plate(o, 1, bx + bw / 2, dn + 2, dn + beamW - 2, dy, dy + bh, s * 1.6, s, mul3(C.superW, 0.6), KB, STILL, winTone);
  // bridge wings and the mast
  beam(o, bx - bw / 2, dy + bh - 1, dn - 1, bx + bw / 2, dy + bh - 1, dn - 1, Math.max(0.2, s * 0.6), C.superW, KB);
  beam(o, bx, dy + bh, dn + beamW / 2, bx, dy + bh + 9, dn + beamW / 2, Math.max(0.12, mr(out, dn, 0.4)), C.steel);
  const fx = bx - dir * 14, fc = FUNNELS[S.funnel], fh = bh + 8;
  plate(o, 0, dn + beamW / 2 - 3, fx - 3.5, fx + 3.5, dy + bh - 4, dy + fh, s, s, fc, KB, STILL, (a, b) => (b > 0.88 ? 0.2 : b > 0.6 && b < 0.72 ? 1.3 : 1));
  plate(o, 1, fx - 3.5, dn + beamW / 2 - 3, dn + beamW / 2 + 3, dy + bh - 4, dy + fh, s, s, fc, KB, STILL, (a, b) => (b > 0.88 ? 0.2 : 1));
  // smoke: a few soft puffs leaning downwind (VAPOUR)
  const wind = world(ctx).wind;
  for (let k2 = 0; k2 < 7; k2++) {
    const f = k2 / 6, rr = 2.2 + 5 * f;
    out(fx + wind * f * 26, dy + fh + 2 + f * 16, -(dn + beamW / 2), rr * 1.4, rr, rr, C.smoke[0] * (1 + 0.4 * f), C.smoke[1] * (1 + 0.4 * f), C.smoke[2] * (1 + 0.4 * f), 0.5 - 0.35 * f, 0, 0, 0, 1, KIND.OTHER, MOVE.VAPOUR);
  }
  if (out.due()) yield;
  // deck cargo: bays of 40 ft boxes from forward of the bridge to the forecastle, and a few aft
  const nBay = Math.floor((len * 0.7) / 13.2);
  const by0 = sternX + dir * (len * 0.17 + bw / 2 + 4);
  const sc = Math.max(s, 0.3);
  const loaded = S.loadK != null ? S.loadK : 1;
  const bayH = (b) => (b < 0 || b >= nBay ? 0 : Math.round((4 + 5 * (hashInts(S.seed, b, 99) / 4294967296)) * loaded * (b === nBay - 1 ? 0.6 : 1)));
  for (let b = 0; b < nBay; b++) {
    const bx0 = by0 + dir * b * 13.2;
    const xa = Math.min(bx0, bx0 + dir * 12.4), xb = Math.max(bx0, bx0 + dir * 12.4);
    if (!nearX(ctx, (xa + xb) / 2, 7)) continue;
    const ht = bayH(b);
    for (let t = 0; t < ht; t++) {
      const ci = hashInts(S.seed, b, t) % LIV.length, col = LIV[ci];
      const yy = dy + t * TIER;
      TTWO = false;
      TRUST = 0;
      // (by night the deck floods light the cargo in its own colours, the upper tiers most)
      FLK = Ls.on ? Ls.night * (0.3 + 0.3 * t / Math.max(1, ht - 1)) : 0; FLC = LAMP_WARM;
      boxFace(o, 0, dn + 1.5, xa, xb, yy, yy + TIER - 0.05, sc * 1.6, mul3(weather(col, (hashInts(S.seed, b, t, 3) & 255) / 255), 0.84), KB, STILL, cargoTone, dn, true);
      FLK = 0;
    }
    // the gap to the next bay: lashing bridges and the boxes inboard, dark
    if (ht > 0) { const gx = dir > 0 ? xb : xa - 0.8; plate(o, 0, dn + 3, gx - 0.1, gx + 0.9, dy, dy + Math.min(ht, bayH(b + 1) || ht) * TIER, sc, Math.min(sc, 0.9), [0.12, 0.12, 0.13], KB, STILL); }
    // the stack's ends, where the bay stands above the next one along (seen as the train passes)
    const hW = bayH(dir > 0 ? b - 1 : b + 1), hE = bayH(dir > 0 ? b + 1 : b - 1);
    const endC = LIV[(b * 3 + S.funnel) % LIV.length];
    if (ht > hW) plate(o, 1, xa, dn + 1.5, dn + beamW - 1.5, dy + hW * TIER, dy + ht * TIER, sc * 2.4, Math.min(sc, 0.9), endC, KB, STILL, endTone);
    if (ht > hE) plate(o, 1, xb, dn + 1.5, dn + beamW - 1.5, dy + hE * TIER, dy + ht * TIER, sc * 2.4, Math.min(sc, 0.9), mul3(endC, 0.58), KB, STILL, endTone);
    if (out.due()) yield;
  }
  // lights
  if (Ls.on) {
    const rr = Math.max(0.2, lampR(dn) * 0.8);
    // the deck floods on the lashing bridges, every other bay, above the cargo
    for (let b = 1; b < nBay; b += 2) {
      const bx1 = by0 + dir * b * 13.2 - dir * 0.4;
      if (nearX(ctx, bx1, 2)) glowPoint(out, bx1, dy + bayH(b) * TIER + 1.2, dn + 1.2, FLOOD, rr * 1.3, 0.16);
    }
    for (let yy = 3; yy < bh - 1; yy += 2.8) for (let w = 0; w < 6; w++) if (r0() < 0.5) L(out, bx - bw / 2 + (w + 0.5) * bw / 6, dy + yy + 1.6, dn + 1.8, 0.9, 0.5, 0.05, WINDOW, 0.9);
    glowPoint(out, bx, dy + bh + 9.5, dn + beamW / 2, WHITE, rr * 1.1, 0.12);
    for (let w = 0; w < 6; w++) glowPoint(out, xs + (w + 0.5) * len / 6, dy + 3, dn - 0.5, SODIUM, rr * 0.8, 0.12);
  }
}
// A tug or a pilot boat on the water: a small hull, a house, a funnel or mast; and its wake.
function harbourBoat(o, x, d, pilot, dir, Ls, seed) {
  const r0 = makeRng(seed), y0 = LV;
  const len = pilot ? 17 : 30, hc = pilot ? [0.2, 0.2, 0.22] : [[0.42, 0.08, 0.06], [0.08, 0.08, 0.09], [0.1, 0.2, 0.36]][Math.floor(r0() * 3)];
  const s = Math.max(0.25, detail(o, d, 1));
  const xs = x - len / 2, xe = x + len / 2;
  plate(o, 0, d, xs, xe, y0, y0 + (pilot ? 2.2 : 3.4), s * 1.4, Math.min(s, 0.6), hc, KB, STILL, (a) => ((dir > 0 ? a : 1 - a) > 0.85 ? 0.85 : 1));
  if (pilot) plate(o, 0, d - 0.05, xs + 1, xe - 1, y0 + 2.2, y0 + 3.0, s * 1.4, Math.min(s, 0.4), [0.78, 0.4, 0.08], KB, STILL);
  const hx = x - dir * len * (pilot ? 0.1 : 0.05);
  boxSolid(o, hx - len * 0.17, hx + len * 0.17, d + 1, d + 6, y0 + (pilot ? 2.6 : 3.4), y0 + (pilot ? 5.8 : 8.4), s, pilot ? [0.78, 0.4, 0.08] : C.superW, KB, STILL, false);
  if (!pilot) boxSolid(o, hx - dir * 6 - 1.2, hx - dir * 6 + 1.2, d + 2.5, d + 4.5, y0 + 3.4, y0 + 11, s, [0.66, 0.11, 0.07], KB, STILL, false);
  beam(o, hx, y0 + (pilot ? 5.8 : 8.4), d + 3, hx, y0 + (pilot ? 9 : 14), d + 3, Math.max(0.08, mr(o, d, 0.2)), C.steelDark);
  // wake: pale strokes trailing behind on the water
  for (let k = 0; k < 8; k++) {
    const f = (k + 0.5) / 8, wx = x - dir * (len / 2 + f * 50);
    for (const sg of [-1, 1]) o(wx, y0 + 0.05, -(d + 3 + sg * f * 8), 3 + 3 * f, 0.03, 0.8, C.wake[0], C.wake[1], C.wake[2], 0.75 - 0.6 * f, 0, 0, 0, 1, KIND.GROUND, STILL);
  }
  // a dark reflection under the hull
  o(x, y0 - 0.6, -(d - 0.5), len * 0.45, 0.8, 0.5, 0.08, 0.11, 0.13, 0.7, 0, 0, 0, 1, KIND.GROUND, STILL);
  if (Ls.on) {
    glowPoint(o, hx, y0 + (pilot ? 9.2 : 14.2), d + 3, WHITE, lampR(d), 0.12);
    glowPoint(o, hx + dir * 2, y0 + (pilot ? 5.5 : 8), d, dir > 0 ? GREEN : RED, lampR(d) * 0.8, 0.12);
  }
}
// A vertical cylinder (silo, tank): rings of splats round the side toward the line, shaded, the top
// edge darker. Seen from below its top is hidden.
function cylinder(o, x, y0, d, R, H, col, s, kind = KB) {
  const rings = Math.max(2, Math.round(H / (s * 1.5)));
  const A0 = -0.15 * Math.PI, A1 = 1.15 * Math.PI;
  for (let i = 0; i < rings; i++) {
    const f = (i + 0.5) / rings, y = y0 + f * H;
    const nA = Math.max(4, Math.round((A1 - A0) * R / (s * 1.5)));
    for (let a = 0; a < nA; a++) {
      const th = A0 + (a + 0.5) / nA * (A1 - A0), ct = Math.cos(th), st = Math.sin(th);
      const k = (0.62 + 0.3 * st - 0.18 * ct) * (f > 0.94 ? 0.75 : 1);
      o(x + ct * R, y, -(d - st * R), Math.min(s, R * 0.9), H / rings * 0.7, s * 0.3, col[0] * k, col[1] * k, col[2] * k, 1, 0, 0, 0, 1, kind, STILL);
    }
  }
}
// A long heap (ore, coal, grain): a half-ellipsoid ridge along x, splats over its face toward us.
function heap(o, rng, x, d, rx, ry, rz, col, s) {
  const nU = Math.max(4, Math.round(rx * 2 / (s * 1.5))), nV = Math.max(2, Math.round(ry * 1.6 / (s * 1.5)));
  for (let i = 0; i < nU; i++) {
    const u = (i + 0.5) / nU * 2 - 1, w = Math.sqrt(Math.max(0, 1 - u * u));
    for (let j = 0; j < nV; j++) {
      const v = (j + 0.5) / nV;                     // 0 the foot .. 1 the crest
      const th = v * Math.PI / 2;
      const yy = LV + 4 + ry * w * Math.sin(th), dd = d - rz * w * Math.cos(th);
      const k = (0.7 + 0.35 * Math.sin(th)) * (0.92 + 0.16 * rng());
      o(x + u * rx, yy, -dd, s, s * 0.7, s * 0.4, col[0] * k, col[1] * k, col[2] * k, 1, 0, 0, 0, 1, KIND.ROCK, STILL);
    }
  }
}
// The far side's set pieces, by type, on the land behind its quay at dh.
function* oppSide(ctx, out0, W, Ls) {
  const out = withMove(out0, STILL);
  for (const { i } of cellsAround(ctx, OCELL, 300)) {
    const Pc = oppPiece(W, i);
    if (!Pc) continue;
    const cx = Pc.wx - ctx.x0;
    if (!nearX(ctx, cx, OCELL / 2 + 120)) continue;
    yield* drip(out, function* (o) {
      const dh = W.dh(Pc.wx), r = makeRng(Pc.seed), y0 = LV + 4.2;
      const s = Math.max(0.6, detail(out, dh, 1.15));
      if (Pc.type === 'bulk') {
        // silos in a row, a headhouse; a gallery down to a shiploader on the quay; heaps behind
        const n = 6 + Math.floor(r() * 6), R = 6 + 2 * r(), H = 34 + 12 * r(), sd = dh + 70 + 40 * r();
        const sx0 = cx - n * R;
        for (let k = 0; k < n; k++) cylinder(o, sx0 + (k + 0.5) * 2 * R, y0, sd, R, H, C.silo, s);
        boxSolid(o, sx0 + R, sx0 + 2 * R * n - R, sd - 5, sd + 5, y0 + H, y0 + H + 9, s, mul3(C.silo, 0.9));
        const gx = sx0 + 2 * R * n + 10;
        beam(o, sx0 + 2 * R * n - R, y0 + H + 4, sd, gx + 60, y0 + 24, dh + 8, Math.max(1.3, mr(out, dh, 2.6)), C.concreteDark);
        for (let k = 1; k < 4; k++) { const f = k / 4; beam(o, lerp(sx0 + 2 * R * n - R, gx + 60, f), y0, lerp(sd, dh + 8, f), lerp(sx0 + 2 * R * n - R, gx + 60, f), lerp(y0 + H + 4, y0 + 24, f), lerp(sd, dh + 8, f), mr(out, dh, 0.9), C.steel); }
        // shiploader: a tower on the quay and its boom over the water toward us
        beam(o, gx + 62, y0, dh + 10, gx + 62, y0 + 28, dh + 10, mr(out, dh, 1.6), C.rtg);
        beam(o, gx + 62, y0 + 28, dh + 10, gx + 62, y0 + 22, dh - 30, mr(out, dh, 1.4), C.rtg);
        for (let k = 0; k < 2; k++) {
          const pc = PILES[Math.floor(r() * PILES.length)];
          heap(o, r, cx + (k - 0.5) * 220 + (r() - 0.5) * 40, dh + 190 + 60 * r(), 70 + 40 * r(), 12 + 8 * r(), 30, pc, s);
        }
      } else if (Pc.type === 'tanks') {
        const n = 5 + Math.floor(r() * 6);
        for (let k = 0; k < n; k++) {
          const R = 13 + 8 * r(), H = 14 + 8 * r();
          const tx = cx + (k - n / 2) * 52 + (r() - 0.5) * 10, td = dh + 70 + (k % 2) * 70 + 20 * r();
          cylinder(o, tx, y0, td, R, H, r() < 0.8 ? C.tank : [0.6, 0.66, 0.58], s);
        }
        // the jetty's loading arms on the quay
        for (let k = 0; k < 3; k++) beam(o, cx + (k - 1) * 18, y0, dh + 4, cx + (k - 1) * 18 + 3, y0 + 14, dh - 2, mr(out, dh, 0.6), C.galv);
      } else if (Pc.type === 'boxes') {
        // another container terminal: cranes facing us, booms up or down over the water, stacks
        const nC = 3 + Math.floor(r() * 3), col = CRANES[Math.floor(r() * CRANES.length)];
        for (let k = 0; k < nC; k++) { const up = r() < 0.6, t = r(); yield* drip(o, (q) => stsCrane(q, cx + (k - (nC - 1) / 2) * 85, dh, up, col, Ls, -1, t, false, ctx)); }
        // its stacks: a mosaic of box ends, a splat or two to a box at this range
        for (let b = 0; b < 6; b++) {
          const bx = cx + (b - 2.5) * 90, bd = dh + 90 + 60 * (b % 2);
          const ht = 2 + Math.floor(r() * 4), cw = Math.max(2.62, s * 1.4), nc = Math.round(76 / cw);
          for (let k = 0; k < nc; k++) for (let t = 0; t < ht; t++) {
            const c = LIV[hashInts(Pc.seed, b, k, t) % LIV.length];
            o(bx - 38 + (k + 0.5) * 76 / nc, y0 + (t + 0.5) * TIER, -bd, 76 / nc * 0.66, TIER * 0.55, 0.3, c[0] * 0.84, c[1] * 0.84, c[2] * 0.84, 1, 0, 0, 0, 1, KB, STILL);
          }
        }
      } else {
        // sheds: long warehouses with low roofs
        for (let k = 0; k < 3; k++) {
          const w = 90 + 60 * r(), sx = cx + (k - 1) * 170, sd = dh + 60 + 60 * r(), h = 12 + 6 * r();
          boxSolid(o, sx - w / 2, sx + w / 2, sd, sd + 50, y0, y0 + h, s, C.shed, KB, STILL, false);
          plate(o, 0, sd - 0.2, sx - w / 2 - 1, sx + w / 2 + 1, y0 + h, y0 + h + 1.2, s, Math.min(s, 0.6), C.shedRoof, KB, STILL);
        }
      }
      if (Ls.on) {
        for (let k = 0; k < 10; k++) glowPoint(out, cx + (k - 4.5) * 55, y0 + 12, dh + 8, k & 1 ? SODIUM : FLOOD, lampR(dh), 0.12, MOVE.CHASE);
      }
      if (out.due()) yield;
    });
  }
}
// The breakwater where the harbour opens: a rubble mound with a concrete crown wall, a light on
// each head of the gaps.
function* breakwater(ctx, out, W, Ls, dLo, dHi) {
  const o = withMove(out, STILL), ws = W.ws;
  const step = Math.max(3, detail(out, 1800, 1.2) * 1.4);
  for (let x = step / 2; x < ctx.length; x += step) {
    const wx = ctx.x0 + x, m = W.mouth(wx);
    if (m < 0.5) continue;
    const gap = noise1(wx / 700, ws + 16) > 0.78;
    if (gap) continue;
    const d = W.db(wx);
    if (d < dLo || d > dHi) continue;
    const s = step * 0.62;
    const j = 0.9 + 0.2 * noise1(wx / 9, ws + 17);
    o(x, LV + 1.2, -d, s, 1.6, 6, C.rock[0] * j, C.rock[1] * j, C.rock[2] * j, 1, 0, 0, 0, 1, KIND.ROCK);
    o(x, LV + 3.2, -(d + 2), s, 1.2, 4, C.armour[0] * j, C.armour[1] * j, C.armour[2] * j, 1, 0, 0, 0, 1, KIND.ROCK);
    o(x, LV + 5.2, -(d + 5), s, 1.0, 1.2, C.concrete[0], C.concrete[1], C.concrete[2], 1, 0, 0, 0, 1, KB);
    // a light at the head of a gap
    const prev = noise1((wx - step) / 700, ws + 16) > 0.78, next = noise1((wx + step) / 700, ws + 16) > 0.78;
    if (prev || next) {
      const H = 16, rr = mr(out, d, 2.4);
      beam(o, x, LV + 5, d + 3, x, LV + 5 + H, d + 3, rr, [0.76, 0.76, 0.74], KB);
      beam(o, x, LV + 5 + H * 0.75, d + 3, x, LV + 5 + H, d + 3, rr * 1.02, next ? [0.66, 0.11, 0.07] : [0.12, 0.42, 0.22], KB);
      glowPoint(out, x, LV + 5 + H + 1, d + 2, next ? RED : GREEN, lampR(d) * (Ls.on ? 1.4 : 0.9), Ls.on ? 0.2 : 0, MOVE.CHASE);
    }
    if (out.due()) yield;
  }
}
// Our quay's berths: ships alongside and the quay cranes, and the quay's lamps; those whose quay
// line (quayAt) lies in [lo, hi), so that the near band draws the pier in open stretches and the mid
// band the quay elsewhere. minD: how near the reflections may come (the band's reach).
function* quay(ctx, out, W, Ls, lo, hi, minD) {
  const o = withMove(out, STILL);
  const logic = ctx.dials.logic || 0;
  const inB = (qd) => qd >= lo && qd < hi;
  yield* pierFace(ctx, out, W, Ls, lo, hi);
  // the basins' ships
  const SL = SECT * P;
  for (const { i: sct } of cellsAround(ctx, SL, 200)) {
    if (sector(W, sct) !== 'open') continue;
    const S = basinShip(W, sct), qs = quayAt(W, S.x);
    if (S.has && inB(qs)) yield* mirrorDrip(out, (q) => ship(ctx, q, S.x - ctx.x0, qs - 2.5 - S.beam, S, Ls), ctx, W, minD);
  }
  for (const { i: j } of cellsAround(ctx, BERTH, 260)) {
    const S = berth(W, j);
    const oS = openAt(W, S.x), oA = openAt(W, S.x - S.len / 2 - 12), oB = openAt(W, S.x + S.len / 2 + 12);
    const drawn = S.has && oS <= 0.5 && oA <= 0.5 && oB <= 0.5;
    const qs = quayAt(W, S.x);
    if (drawn && inB(qs)) yield* drip(out, (q) => ship(ctx, q, S.x - ctx.x0, qs + 2.5, S, Ls));
    for (const cr of S.cranes) {
      const x = cr.x - ctx.x0, qc = quayAt(W, cr.x);
      if (!nearX(ctx, x, 70) || !inB(qc)) continue;
      const flip = openAt(W, cr.x) > 0.5;
      let up = cr.up || !drawn;
      if (flip) {
        const BS = basinShip(W, Math.floor(cr.x / SL));
        up = !(BS.has && Math.abs(cr.x - BS.x) < BS.len / 2 - 15) || cr.t < 0.3;
      }
      const build = (q) => stsCrane(q, x, qc, up, S.craneCol, Ls, flip ? -1 : 1, cr.t, logic > 0.2 && !up && cr.house < 0.25 * logic + 0.1, ctx);
      if (flip) yield* mirrorDrip(o, build, ctx, W, minD);
      else yield* drip(o, build);
    }
    // the quay's lamp row (night)
    if (Ls.on) {
      for (let wx = Math.ceil((j * BERTH) / 40) * 40; wx < (j + 1) * BERTH; wx += 40) {
        const x = wx - ctx.x0, qd = quayAt(W, wx);
        if (x < -1 || x > ctx.length + 1 || !inB(qd)) continue;
        glowPoint(out, x, DECK + 12, qd + (openAt(W, wx) > 0.5 ? 40 : -20), SODIUM, lampR(qd), 0.12, MOVE.CHASE);
      }
    }
  }
}
// The pier's face toward us across the basin (open stretches): a concrete wall from the water up to
// the deck, its coping, black fenders, ladders; seen again in the water.
function* pierFace(ctx, out, W, Ls, lo, hi) {
  const o = withMove(out, STILL);
  const step = Math.max(0.6, detail(out, (lo + Math.min(hi, 420)) / 2, 1.3));
  const H = DECK - LVB;
  for (let x = step / 2; x < ctx.length; x += step) {
    const wx = ctx.x0 + x;
    if (openAt(W, wx) <= 0.5) continue;
    const dq = quayAt(W, wx), k = 0.92 + 0.12 * noise1(wx / 7, W.ws + 50);
    if (dq < lo || dq >= hi) continue;
    const c = mul3(C.concreteDark, k);
    o(x, LVB + H * 0.5, -dq, step * 0.68, H * 0.3, 0.2, c[0] * 0.85, c[1] * 0.85, c[2] * 0.85, 1, 0, 0, 0, 1, KB);
    o(x, DECK - 0.15, -(dq - 0.05), step * 0.68, 0.12, 0.2, C.concrete[0], C.concrete[1], C.concrete[2], 1, 0, 0, 0, 1, KB);
    // its reflection, in the water just short of the wall
    const t = (EYE - LVB) / (EYE - (2 * LVB - (LVB + H * 0.5)));
    o(x, LVB + 0.02, -(dq * t), step * 0.68 * t, H * 0.34 * t, 0.2, c[0] * 0.45 + C.water[0] * 0.3, c[1] * 0.45 + C.water[1] * 0.3, c[2] * 0.45 + C.water[2] * 0.3, 0.85, 0, 0, 0, 1, KIND.GROUND);
    const every = Math.max(2, Math.round(24 / step)), slot = Math.floor(wx / step) % every;
    if (slot === 0) o(x, LVB + H * 0.55, -(dq - 0.4), 0.9, H * 0.32, 0.3, 0.07, 0.07, 0.08, 1, 0, 0, 0, 1, KB);
    // by night: a lamp on the coping between each pair of fenders (MOVE.CHASE with the quay's
    // row) and its wash down the wall. (No image in the water: anything laid on the water for it
    // sits under the lamp only from straight abeam, and slides off it as the train passes.)
    if (Ls.on && slot === (every >> 1)) {
      const lr = Math.max(0.1, 0.0009 * dq);
      glowPoint(out, x, DECK + 0.25, dq - 0.3, SODIUM, lr, 0.12, MOVE.CHASE);
      L(out, x, LVB + H * 0.6, dq - 0.12, 3.2, H * 0.36, 0.05, SODIUM, 0.2 * Ls.night, MOVE.CHASE);
    }
    if (out.due()) yield;
  }
}
// The harbour's water, the apron behind our quay, the far side's land: a fill over the mid band.
function* midGround(ctx, out, W, Ls, n) {
  if (n <= 0) return;
  const rng = ctx.rng, dn = 300, df = 3000, p = 1.6, cover = 2.6;
  const a1 = 1 - p, A = Math.pow(dn, a1), Bq = Math.pow(df, a1), Z = (Bq - A) / a1, Lx = ctx.length;
  for (let i = 0; i < n; i++) {
    const u = (i + rng()) / n, d = Math.pow(A + u * (Bq - A), 1 / a1);
    const x = rng() * Lx, wx = ctx.x0 + x;
    const dens = (n * Math.pow(d, -p) / Z) / Lx;
    const r = clamp(Math.sqrt(cover / (Math.PI * dens)), 0.0015 * d, 0.05 * d);
    const dq = quayAt(W, wx), op = openAt(W, wx) > 0.5;
    let c, y, fl = 0.08;
    if (d < dq && d > basinAt(W, wx)) {
      c = mix3(C.water, C.waterFar, smooth(300, dq, d)); y = LVB; fl = 0.03;
      if (rng() < 0.08) c = mix3(c, C.glint, 0.25 + 0.25 * rng());
    } else if (d < dq) { c = (d > dq - 32 && d < dq - 28) ? C.rail : C.paving; y = DECK; }
    else if (op && d < dq + PIER) { c = (d > dq + 28 && d < dq + 32) ? C.rail : C.paving; y = DECK; }
    else {
      const m = W.mouth(wx), dh = W.dh(wx), dl = W.dl(wx);
      if (m < 0.5 && d > dh && d < dl) { c = mix3(C.pavingB, C.farLand, 0.4); y = LV + 4.2; }
      else {
        c = mix3(C.water, C.waterFar, smooth(dq, dq + 1500, d)); y = LV; fl = 0.03;
        // the sun's glitter: pale strokes now and then
        if (rng() < 0.1) c = mix3(c, C.glint, 0.35 + 0.3 * rng());
      }
    }
    const k = 0.92 + 0.16 * rng();
    out(x, y, -d, r * (0.9 + 0.5 * rng()), r * fl, r * 0.8, c[0] * k, c[1] * k, c[2] * k, 1, 0, 0, 0, 1, KIND.GROUND);
    if (out.due()) yield;
  }
}
function* mid(ctx, emit) {
  const W = world(ctx), Ls = lightState(ctx);
  const props = (o) => midProps(ctx, o, W, Ls);
  const out = makeOut(ctx, emit, { zMargin: 150, detailK: fitK(ctx, props, 0.64, { zMargin: 150 }, 0.8) });
  out.limit = ctx.count * 0.8;
  yield* props(out);
  out.limit = Infinity;
  yield* midGround(ctx, out, W, Ls, out.left());
}
function* midProps(ctx, out, W, Ls) {
  const o = withMove(out, STILL);
  const logic = ctx.dials.logic || 0;
  // our quay: berths, ships, cranes. In open stretches the quay is a pier across the basin: the
  // ship lies on its near face, toward us, the cranes stand behind her with their booms out over
  // her, and both are seen again in the water.
  yield* quay(ctx, out, W, Ls, 300, 1e9, 152);
  // tugs and the pilot boat
  for (const { i } of cellsAround(ctx, 700, 40)) {
    const r = makeRng(hashInts(W.ws, 210, i));
    if (r() > 0.55) continue;
    const wx = (i + r()) * 700, dq = W.dq(wx), x = wx - ctx.x0;
    const far = W.mouth(wx) > 0.5 ? W.db(wx) - 80 : W.dh(wx) - 80;
    const d = dq + 90 + (far - dq - 90) * r();
    if (!nearX(ctx, x, 60)) continue;
    harbourBoat(o, x, d, r() < 0.3, r() < 0.5 ? 1 : -1, Ls, hashInts(W.ws, 211, i));
    if (out.due()) yield;
  }
  yield* oppSide(ctx, out, W, Ls);
  yield* breakwater(ctx, out, W, Ls, 300, 3000);
  // dreamlike: a container ship sailing in the air over the quay
  const topo = ctx.dials.topology || 0;
  if (topo > 0.2) {
    for (const { i } of cellsAround(ctx, 2600, 260)) {
      const r = makeRng(hashInts(W.ws, 220, i));
      if (r() > 0.3 + 0.5 * topo) continue;
      const wx = (i + 0.5) * 2600, lift = 70 + 40 * r();
      const S = { len: 220, beam: 36, dir: r() < 0.5 ? 1 : -1, hull: 1, funnel: Math.floor(r() * FUNNELS.length), seed: hashInts(W.ws, 221, i) };
      const so = (x, y, z, sx, sy, sz, rr, g, b, op, qx, qy, qz, qw, kd, m) => out(x, y + lift, z, sx, sy, sz, rr, g, b, op, qx, qy, qz, qw, kd === KIND.LIGHT ? kd : KIND.SURREAL, m);
      so.due = out.due; so.density = out.density; so.ctx = ctx; so.left = () => out.left(); so.detailK = out.detailK; so.q = out.q;
      yield* drip(so, (q) => ship(ctx, q, wx - ctx.x0, W.dq(wx) + 60, S, Ls));
    }
  }
}

// ---------------------------------------------------------------------------------------------
// The far band: the roads and the open sea, a low far shore, another port's cranes, a lighthouse
// ---------------------------------------------------------------------------------------------
function farShip(o, x, d, len, seed, Ls) {
  const r0 = makeRng(seed), y0 = LV, hull = HULLS[Math.floor(r0() * HULLS.length)];
  const s = Math.max(1.2, 0.0009 * d);
  const box = r0() < 0.65, dir = r0() < 0.5 ? 1 : -1;
  const n = Math.max(3, Math.round(len / (s * 2.2)));
  for (let i = 0; i < n; i++) {
    const f = (i + 0.5) / n, px = x + (f - 0.5) * len;
    o(px, y0 + 4, -d, len / n * 0.7, 3.5, s, hull[0], hull[1], hull[2], 1, 0, 0, 0, 1, KB, STILL);
    if (box && f > 0.12 && f < 0.78) { const c = LIV[(i * 7 + (seed & 7)) % LIV.length]; o(px, y0 + 11.5, -d, len / n * 0.7, 3.5, s, c[0], c[1], c[2], 1, 0, 0, 0, 1, KB, STILL); }
  }
  const bx = x - dir * len * 0.34;
  o(bx, y0 + 16, -d, Math.max(5, s), 9, s, C.superW[0], C.superW[1], C.superW[2], 1, 0, 0, 0, 1, KB, STILL);
  if (Ls.on) for (const f of [-0.4, 0, 0.4]) glowPoint(o, x + f * len, y0 + 14, d - 2, f === 0 ? WHITE : SODIUM, lampR(d) * 1.2, 0.12);
}
function* far(ctx, emit) {
  const out = makeOut(ctx, emit, { zMargin: 700 });
  const W = world(ctx), Ls = lightState(ctx), rng = ctx.rng, ws = W.ws;
  const o = withMove(out, STILL);
  out.limit = ctx.count * 0.5;
  // the far shore: where it runs, 8 to 12 km off; low hills on it
  const shore = (wx) => 8200 + 3600 * noise1(wx / 9000, ws + 60);
  const hillN = Math.round(900 * Math.sqrt(out.density));
  for (let k = 0; k < hillN; k++) {
    const x = (k + rng()) / hillN * ctx.length, wx = ctx.x0 + x;
    const d = shore(wx) + 400;
    const h = 20 + 110 * Math.pow(noise1(wx / 3200, ws + 61), 2) + 25 * noise1(wx / 700, ws + 62);
    const sx = ctx.length / hillN * 1.3;
    const fill = Math.max(1, Math.round(h / 30));
    for (let j = 0; j < fill; j++) {
      const f = (j + 0.5) / fill;
      out(x, LV + h * f * 0.98, -d, sx, h / fill * 0.62, 30, C.farHill[0] * (0.8 + 0.2 * f), C.farHill[1] * (0.8 + 0.2 * f), C.farHill[2] * (0.8 + 0.2 * f), 1, 0, 0, 0, 1, KIND.GROUND);
    }
    if (out.due()) yield;
  }
  // ships at anchor in the roads
  for (const { i } of cellsAround(ctx, 1300, 200)) {
    const r = makeRng(hashInts(ws, 400, i));
    if (r() > 0.6) continue;
    const wx = (i + r()) * 1300, d = 3400 + 4200 * r();
    if (d > shore(wx) - 300) continue;
    farShip(o, wx - ctx.x0, d, 180 + 160 * r(), hashInts(ws, 401, i), Ls);
    if (out.due()) yield;
  }
  // another port's cranes on the skyline, in stretches
  for (const { i } of cellsAround(ctx, 7000, 600)) {
    const r = makeRng(hashInts(ws, 410, i));
    if (r() > 0.55) continue;
    const wx = (i + 0.5) * 7000, d = shore(wx) - 150, n = 4 + Math.floor(r() * 5);
    const col = CRANES[Math.floor(r() * CRANES.length)];
    for (let k = 0; k < n; k++) {
      const x = wx + (k - n / 2) * 110 - ctx.x0, rr = Math.max(2, 0.0007 * d), up = r() < 0.5;
      if (!nearX(ctx, x, 80)) continue;
      for (const lx of [-9, 9]) beam(o, x + lx, LV, d, x + lx, LV + 50, d, rr, col);
      beam(o, x - 9, LV + 50, d, x + 9, LV + 50, d, rr, col);
      beam(o, x, LV + 50, d + 40, x, up ? LV + 105 : LV + 50, up ? d - 10 : d - 60, rr, col);
      beam(o, x, LV + 50, d - 2, x, LV + 80, d + 10, rr, col);
      glowPoint(out, x, LV + 82, d, RED, lampR(d) * 1.3, Ls.on ? 0.15 : 0);
    }
    if (out.due()) yield;
  }
  // a lighthouse on a headland
  for (const { i } of cellsAround(ctx, 9000, 300)) {
    const r = makeRng(hashInts(ws, 420, i));
    if (r() > 0.5) continue;
    const wx = (i + 0.5) * 9000, d = shore(wx) + 100, x = wx - ctx.x0;
    if (!nearX(ctx, x, 40)) continue;
    const rr = Math.max(4, 0.0011 * d);
    beam(o, x, LV + 20, d, x, LV + 62, d, rr, [0.78, 0.78, 0.76], KB);
    beam(o, x, LV + 40, d, x, LV + 48, d, rr * 1.02, [0.66, 0.11, 0.07], KB);
    glowPoint(out, x, LV + 64, d - 2, [1, 0.95, 0.8], lampR(d) * (Ls.on ? 2 : 1.2), Ls.on ? 0.3 : 0, MOVE.CHASE);
    if (Ls.on) {
      const q = quatXTo(1, 0, 0.35);
      out(x, LV + 64, -(d - 3), 600, 6, 6, 1, 0.95, 0.8, 0.08, q[0], q[1], q[2], q[3], KIND.LIGHT, MOVE.CHASE);
    }
  }
  // far lights at night: strings along the far shore
  if (Ls.on) {
    for (let k = 0; k < 700 * Math.sqrt(out.density); k++) {
      const x = rng() * ctx.length, wx = ctx.x0 + x;
      if (noise1(wx / 2500, ws + 63) < 0.4) continue;
      const d = shore(wx) + 80 + 400 * rng();
      glowPoint(out, x, LV + 4 + 14 * rng(), d, rng() < 0.7 ? SODIUM : WARMW, lampR(d), 0.1, rng() < 0.4 ? MOVE.CHASE : 0);
      if (out.due()) yield;
    }
  }
  out.limit = Infinity;
  // the sea to the shore, then the shore's land
  const n = out.left(), dn = 3000, df = 13000, p = 1.25;
  const a1 = 1 - p, A = Math.pow(dn, a1), Bq = Math.pow(df, a1), Z = (Bq - A) / a1, Lx = ctx.length;
  for (let i = 0; i < n; i++) {
    const u = (i + rng()) / n, d = Math.pow(A + u * (Bq - A), 1 / a1);
    const x = rng() * Lx, wx = ctx.x0 + x;
    const dens = (n * Math.pow(d, -p) / Z) / Lx;
    const r = clamp(Math.sqrt(2.4 / (Math.PI * dens)), 0.0015 * d, 0.05 * d);
    let c = C.waterFar, y = LV, fl = 0.03;
    if (d > shore(wx)) { c = C.farLand; y = LV + 3; fl = 0.08; }
    else if (W.mouth(wx) < 0.5 && d < W.dl(wx) + 200) { c = mix3(C.pavingB, C.farLand, 0.5); y = LV + 4; }
    else if (rng() < 0.08) c = mix3(c, C.glint, 0.3);
    const k = 0.93 + 0.14 * rng();
    out(x, y, -d, r * 1.1, r * fl, r * 0.8, c[0] * k, c[1] * k, c[2] * k, 1, 0, 0, 0, 1, KIND.GROUND);
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// Trackside: ballast, sidings with wagons, the fence, sleepers, signals
// ---------------------------------------------------------------------------------------------
const SID = [8.6, 13.4];
function* trackside(ctx, emit) {
  const out = makeOut(ctx, emit);
  const W = world(ctx), Ls = lightState(ctx), rng = ctx.rng, ws = W.ws;
  const o = withMove(out, STILL);
  out.limit = ctx.count * 0.72;
  // the sidings: rails and sleepers
  for (const d of SID) {
    for (const g of [-0.72, 0.72]) for (let x = 0.5; x < ctx.length; x += 1.0) {
      out(x, -0.05, -(d + g), 0.62, 0.07, 0.05, C.rail[0], C.rail[1], C.rail[2], 1, 0, 0, 0, 1, KIND.GROUND);
      out(x, 0.03, -(d + g), 0.62, 0.02, 0.035, C.railTop[0], C.railTop[1], C.railTop[2], 1, 0, 0, 0, 1, KIND.GROUND);
    }
    for (let x = 0.33; x < ctx.length; x += 0.66) out(x, -0.2, -d, 0.13, 0.06, 1.3, C.sleeper[0], C.sleeper[1], C.sleeper[2], 1, 0, 0, 0, 1, KIND.GROUND);
    if (out.due()) yield;
  }
  // rakes of container wagons on the sidings
  const WL = 19.6;
  for (let t = 1; t < SID.length; t++) {
    const d = SID[t];
    const k0 = Math.floor((ctx.x0 - 12) / WL), k1 = Math.floor((ctx.x0 + ctx.length + 12) / WL);
    for (let k = k0; k <= k1; k++) {
      const wxm = k * WL + WL / 2;
      if (noise1(wxm / 420, ws + 30 + t) < 0.74) continue;     // a rake now and then: it hides the yard
      const h = hashInts(ws, 31, t, k);
      const x = wxm - ctx.x0, df = d - 1.22, s = Math.max(0.06, boxS(out, df, 1.1));
      beam(o, x - 9.4, 1.0, d - 1.1, x + 9.4, 1.0, d - 1.1, 0.16, C.wagon, KB);
      beam(o, x - 9.4, 0.72, d - 1.0, x + 9.4, 0.72, d - 1.0, 0.1, mul3(C.wagon, 0.6), KB);
      for (const f of [-7.4, 7.4]) for (const w of [-0.9, 0.9]) o(x + f + w, 0.45, -(d - 0.8), 0.42, 0.42, 0.08, C.tyre[0], C.tyre[1], C.tyre[2], 1, 0, 0, 0, 1, KB);
      if (((h >>> 4) & 7) === 0) continue;
      const c1 = LIV[(h >>> 8) % LIV.length], c2 = LIV[(h >>> 16) % LIV.length], two = ((h >>> 12) & 3) === 0;
      const yb = 1.2;
      // By night the boxes on the wagons are lit a little in their own colours (the light of our
      // own train's windows, 13 m off): unlit, a rake was a black slab across the middle of the
      // frame for as long as it lasted, with the lit terminal hidden behind it.
      // (Each box through drip(): one was 1300 splats in a single slice, and twice that lit.)
      const wk = Ls.on ? 0.42 * Ls.night : 0;
      const one = (q, xa, w, cc) => { TD = false; TRUST = 0;
        TTWO = false;
        FLK = wk; FLC = [WARMW[0], WARMW[1], WARMW[2]];
        boxFace(q, 0, df, xa, xa + w, yb, yb + TIER, s * 1.5, mul3(cc, 0.84), KB, STILL, sideTone, df);
        FLK = wk * 0.6; FLC.side = -0.02;
        boxFace(q, 1, xa, df, d + 1.22, yb, yb + TIER, s, cc, KB, STILL, endTone, df);
        FLC.side = 0.02;
        boxFace(q, 1, xa + w, df, d + 1.22, yb, yb + TIER, s, mul3(cc, 0.58), KB, STILL, endTone, df);
        FLK = 0; FLC = null;
      };
      if (two) { yield* drip(o, (q) => one(q, x - 6.15, 6.06, c1)); yield* drip(o, (q) => one(q, x + 0.09, 6.06, c2)); } else yield* drip(o, (q) => one(q, x - 6.1, 12.19, c1));
      if (out.due()) yield;
    }
  }
  // signals by the line, now and then; relay cabinets
  for (const { i, x } of cellsAround(ctx, 420, 2)) {
    const r = makeRng(hashInts(ws, 32, i));
    const sx = x + 60 + 300 * r();
    if (!nearX(ctx, sx, 1)) continue;
    beam(out, sx, -0.4, 6.4, sx, 4.6, 6.4, 0.09, C.steel, KIND.MAST, STILL);
    out(sx, 4.9, -6.35, 0.32, 0.6, 0.12, 0.06, 0.06, 0.06, 1, 0, 0, 0, 1, KIND.MAST, STILL);
    const g = r() < 0.6;
    glowPoint(out, sx, g ? 4.75 : 5.1, 6.2, g ? GREEN : RED, 0.08, Ls.on ? 0.25 : 0.1);
    o(sx + 3, 0.2, -6.8, 0.6, 0.65, 0.35, C.cabinet[0], C.cabinet[1], C.cabinet[2], 1, 0, 0, 0, 1, KIND.OTHER);
  }
  // stacked sleepers in piles beyond the sidings
  for (const { i, x } of cellsAround(ctx, 150, 8)) {
    const r = makeRng(hashInts(ws, 33, i));
    if (r() > 0.4) continue;
    const px = x + 20 + 100 * r(), pd = 17.5 + 3 * r(), len = 6 + 8 * r(), layers = 5 + Math.floor(r() * 7);
    if (!nearX(ctx, px, len)) continue;
    for (let l = 0; l < layers; l++) {
      const y = -0.5 + l * 0.27 + 0.12;
      for (let k = 0; k < Math.round(len / 0.32); k++) o(px - len / 2 + (k + 0.5) * 0.32, y, -pd, 0.12, 0.1, 1.25, C.sleeper[0] * 1.05, C.sleeper[1] * 1.05, C.sleeper[2] * 1.05, 1, 0, 0, 0, 1, KIND.OTHER);
      o(px, y + 0.14, -(pd - 1.1), len / 2, 0.03, 0.05, 0.3, 0.22, 0.15, 1, 0, 0, 0, 1, KIND.OTHER);
    }
    if (out.due()) yield;
  }
  // the palisade fence at the terminal's edge: pales and two rails
  // (in stretches; elsewhere a line of concrete barriers, low)
  const FD = 25.5, pale = 0.22;
  const palisade = (wx) => noise1(wx / 340, ws + 35) > 0.5;
  for (let x = pale / 2; x < ctx.length; x += pale) {
    if (!palisade(ctx.x0 + x)) continue;
    out(x, -0.5 + 1.2, -FD, 0.035, 1.2, 0.02, C.fence[0], C.fence[1], C.fence[2], 1, 0, 0, 0, 1, KIND.FENCE);
    out(x, -0.5 + 2.52, -FD, 0.03, 0.1, 0.02, C.fence[0] * 0.9, C.fence[1] * 0.9, C.fence[2] * 0.9, 1, 0, 0, 0, 1, KIND.FENCE);
    if (out.due()) yield;
  }
  for (let x = 0.5; x < ctx.length; x += 1) {
    if (palisade(ctx.x0 + x)) for (const y of [0.4, 2.1]) out(x, y - 0.5, -(FD + 0.06), 0.62, 0.05, 0.03, C.fence[0] * 0.7, C.fence[1] * 0.7, C.fence[2] * 0.7, 1, 0, 0, 0, 1, KIND.FENCE);
    else {
      const seam = ((ctx.x0 + x) % 4 + 4) % 4 < 1;
      const k = seam ? 0.7 : 1;
      out(x, -0.5 + 0.55, -FD, 0.62, 0.42, 0.04, C.concrete[0] * k, C.concrete[1] * k, C.concrete[2] * k, 1, 0, 0, 0, 1, KIND.FENCE);
      out(x, -0.5 + 0.12, -(FD - 0.25), 0.62, 0.1, 0.2, C.concrete[0] * 0.8, C.concrete[1] * 0.8, C.concrete[2] * 0.8, 1, 0, 0, 0, 1, KIND.FENCE);
    }
  }
  out.limit = Infinity;
  // the ground: ballast by the line, the sidings' ballast, gravel and weeds to the fence and beyond
  const n = out.left();
  for (let i = 0; i < n; i++) {
    const d = 2.6 + Math.pow((i + rng()) / n, 1.3) * 27.4, x = rng() * ctx.length, wx = ctx.x0 + x;
    const r = clamp(0.1 + d * 0.028, 0.1, 1.2);
    let c;
    if (d < 4.4) c = C.ballast;
    else if (d < 6.8) c = C.ballastDark;
    else if (d < 15.4) c = (rng() < 0.5 ? C.ballast : C.ballastDark);
    else if (d < 25.3) c = noise2(wx / 9, d / 5, ws + 34) > 0.6 ? C.weeds : C.gravel;
    else c = C.asphalt;
    const k = 0.85 + 0.3 * rng();
    const y = d < 8 ? -0.5 * clamp((d - 2) / 6, 0, 1) - 0.02 : DECK + (d > 6.8 && d < 15.4 ? 0.2 : 0);
    out(x, y, -d, r, r * 0.1, r * 0.8, c[0] * k, c[1] * k, c[2] * k, 1, 0, 0, 0, 1, KIND.GROUND);
    if (out.due()) yield;
  }
}

export const portBiome = {
  name: 'port',
  palette: PAL,
  terrain: TERRAIN,
  // clear sea air: the far side of the harbour stays crisp, the far shore goes pale
  hazeDist: 6500,
  // the near band carries the yard
  shares: { trackside: 0.12, near: 0.5, mid: 0.26, far: 0.12 },
  beatKinds: [],
  lightsOnKick: true,
  horizon: 0.04,
  sky: { clear: 0.4 },
  generators: { trackside, near, mid, far },
};

// For scripts: the layout for a seed string. w = _debug.at('7'); w.sectors(0, 20000); w.berths(0, 5000)
export const _debug = {
  at(seedStr) {
    const terrain = makeTerrain(hashString(String(seedStr)), TERRAIN);
    const W = world({ terrain });
    return {
      W,
      sectors(a, b) { const res = []; for (let s = Math.floor(a / (P * SECT)); s <= Math.floor(b / (P * SECT)); s++) res.push({ x: s * P * SECT, type: sector(W, s) }); return res; },
      berths(a, b) { const res = []; for (let j = Math.floor(a / BERTH); j <= Math.floor(b / BERTH); j++) { const S = berth(W, j); res.push({ x: Math.round(S.x), ship: S.has, len: Math.round(S.len), cranes: S.cranes.map((c) => Math.round(c.x) + (c.up ? 'u' : 'd')).join(' ') }); } return res; },
      edges: (wx) => ({ dq: W.dq(wx), dh: W.dh(wx), dl: W.dl(wx), db: W.db(wx), mouth: W.mouth(wx) }),
    };
  },
};
