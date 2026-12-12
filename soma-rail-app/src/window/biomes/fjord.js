// "Fjord": an arctic fjord on a polar night, under the aurora. The line runs along the near shore
// of a long sound: a snowfield falls from the track past the coast road to the water, and across
// the water a wall of mountain rises 300 to 1000 m straight out of the fjord, dark rock on its
// steep faces, snow following the rock (couloirs widening into fans, broken ledges on dipping
// strata, streaks on steep ground, a wandering snow line), ice falls hanging down it, a fringe of
// spruce and birch on the scree at its foot. Now and then the wall opens and the fjord winds on
// between overlapping ranges, peaks behind peaks, out towards the open sea. On the near side:
// rorbuer (red and ochre fishing cabins on stilts), stockfish drying racks, harbours with a quay,
// warehouses, lamps and moored fishing boats, boathouses, a white wooden church, reindeer, a skier
// with a head torch, the road with its snow poles and a car now and then, boats at anchor, skerries
// and ice floes off the shore. Out on the water: islands joined by a cable-stayed
// bridge, a lighthouse on its skerry, the coastal ship lit from stem to stern, small boats, and
// hamlets strung along the far shore.
//
// Structure (as estuary.js): one pure layout of WORLD x, hashed from the world seed and cached per
// world (world()): the shore line, the harbours, the three wall layers (wallAt), the bridge,
// lighthouse, ship and hamlet sites. Every band reads the same layout, so nothing jumps at a chunk
// seam or a band border; only the fills use the chunk's own rng. The water is a mirror: everything
// that stands near it is drawn a second time upside down below LV (mirrorOut: darker, still,
// lights as a soft image and a streak down the water), under a thin dark veil whose opacity
// follows the angle the line sees the water at. The walls' own image is as bright as the water's
// reflectance where the sight line meets it (mirrorK: brighter toward the far shore), broken by
// ripple bands. The walls are drawn as their face to the line
// (wallFace): columns of splats lying in the face, spaced by the face's own visible area so a wall
// costs the same per pixel at 800 m and at 9 km; a crest line in two splats per column keeps the
// skyline sharp; each splat is shaken off the column grid and the snow is a blended cover, not a
// threshold, so no patch edge steps. The far band hides the faces the front wall covers (makeHide:
// a threshold per column worked out along every sight line the window has), so a hidden range
// costs nothing. The near slope is concave (slopeY) so the whole of it shows from the train.
//
// Light: the hours are held in the polar night (hours [22, 2.5], holdHours): full dark, stars,
// the Milky Way and the aurora, which is sky.js's (sky.aurora), never splats. Snow is painted pale
// grey-blue so that after the night tint it still reads as dim blue snow against black rock, and
// the faint green on the snow's upper faces is the aurora's light. Everything people made is a
// light (a channel >= 0.97, KIND.LIGHT) or a surface lit by hand around one: windows with a glow
// on their own wall and a pool on the snow, door lamps, quay and road lamps with their pools and a
// glint on the water, the ship's decks, the bridge's deck lamps and its towers' red lights, the
// lighthouse's lantern and its two long faint beams. gold is low (0.15): no warm cast.
//
// The beat: the lights answer (lightsOnKick). Cabins, rorbuer, warehouses and the church answer
// in a chorus (kit chorus(), eight groups by building), never a grove: their windows are lights
// that never hop. Lamp rows (quay lamps, harbour road lamps, the ship's promenade, the bridge's
// deck lamps, hamlet road lights) are MOVE.CHASE, a wave running along x. Trees stand in clumps;
// spruce on groups 1 and 3, birch on 0 and 2, by a 7 m checkerboard (two apart: never lit together). Boats and
// the ship are rigid (MOVE.STILL); reindeer and the skier are MOVE.FLASH; chimney smoke is
// MOVE.VAPOUR. The cars are riders (MOVE.RIDE, kit rideCell): carried along the road at a sixth
// of the train's speed, lamps and all. The rock, the snow, the walls and the water never swell (beatKinds: []); mirror
// images are STILL but for chase and vapour, which keep their class. midHue 0.12: the shader's
// turn warms the lights a little towards rose.
//
// Layout by band: trackside: ballast, a low plough berm, snow with boulders and birch scrub.
// Near (30-300 m): the road (half way down the slope where it is wide, along the back of the quay
// in a harbour; snow poles every 40 m, a car every two km or so, lamps near harbours), the
// snowfield on both sides of it with capped boulders and willow scrub, rorbuer, a boathouse every
// 400 m (so the shore is never dark for long), racks, tree clumps, reindeer, the skier and his
// track, the church, harbours (quay, sheds, lamps, boats), the shore with its ice shelf, floes and
// floe fields, skerries, boats at anchor, the water. Mid (300-3000 m): bridge, lighthouse, ship,
// boats, skerries, hamlets, the front wall where it stands closer than 3 km, its ice falls and its
// image, the trees on its apron, water. Far (3-14 km): the three wall layers by visible area, their
// images and ice falls, and water where the fjord runs on through an opening.
//
// Surreal dials: scale stacks rorbuer into towers, each storey a whole lit cabin, and raises a
// lighthouse of impossible height; topology lifts a fishing boat into the air, sailing over the
// fjord with its lights on and its image deep in the water; logic freezes an ice fall running
// upward, out of the crest into the sky. matter and time are not used.
import { hashInts, hashString, makeRng, noise1, noise2 } from '../rng.js';
import { makeTerrain } from '../terrain.js';
import {
  KIND, MOVE, makeOut, worldSeed, worldRng, worldHash, cellsAround, detail, jitter, mul3, mix3, smooth,
  clamp, lerp, strut, quatXTo, quatUpTo, grove, chorus, facetRock, norm3, rideCell,
} from './kit.js';

// ---------------------------------------------------------------------------------------------
// Levels and colours
// ---------------------------------------------------------------------------------------------
const LV = -16;               // the fjord's water, 16 m under the rail
const EYE = 2.6;              // the eye above the rail (layers.js CAMERA_HEIGHT)
const EYE_W = EYE - LV;       // the eye above the water: 18.6 m
const BENCH = -0.8;           // the shelf the line runs on, at the top of the slope to the water

const PAL = {
  ground: [0.6, 0.64, 0.7],
  // what the engine draws below the horizon behind the splats: seen through the water's veil it is
  // the reflected night sky (the tint takes it nearly to black)
  underlay: [0.1, 0.13, 0.2],
  foliage: [0.05, 0.08, 0.06],
  rock: [0.13, 0.13, 0.14],
};
const TERRAIN = { cutting: 0.6, roll: 0, rise: 0, hills: 0, mountains: 0 };

// Natural colours stay <= 0.8 per channel. By night the tint takes them to about a fifth, so snow is
// painted as pale as allowed (it must still read as a dim blue-grey) and everything else goes dark.
const C = {
  snow: [0.76, 0.79, 0.82],
  snowWall: [0.74, 0.78, 0.8],
  snowGreen: [0.64, 0.8, 0.72],      // snow facing the sky under the aurora
  rock: [0.12, 0.12, 0.13],
  rockDark: [0.07, 0.07, 0.08],
  ice: [0.62, 0.76, 0.8],
  iceShelf: [0.52, 0.6, 0.66],
  water: [0.025, 0.04, 0.065],
  stones: [0.13, 0.12, 0.12],
  ballast: [0.3, 0.29, 0.28],
  sleeper: [0.2, 0.17, 0.15],
  road: [0.44, 0.45, 0.48],
  rut: [0.26, 0.26, 0.27],
  quay: [0.24, 0.22, 0.2],
  timber: [0.17, 0.13, 0.1],
  spruce: [0.045, 0.075, 0.055],
  spruceSnow: [0.6, 0.65, 0.7],
  birch: [0.62, 0.6, 0.56],
  twig: [0.15, 0.12, 0.11],
  red: [0.48, 0.09, 0.06],
  ochre: [0.6, 0.4, 0.12],
  whiteWood: [0.74, 0.74, 0.72],
  roofDark: [0.12, 0.1, 0.1],
  hull: [0.06, 0.07, 0.09],
  hullBlue: [0.07, 0.15, 0.3],
  hullRed: [0.4, 0.08, 0.06],
  hullWhite: [0.7, 0.7, 0.68],
  fish: [0.32, 0.29, 0.24],
  deer: [0.22, 0.19, 0.16],
  deerPale: [0.66, 0.64, 0.6],
  antler: [0.36, 0.32, 0.26],
  coat: [0.55, 0.1, 0.08],
  smoke: [0.5, 0.5, 0.55],
  steel: [0.14, 0.14, 0.15],
  tower: [0.74, 0.74, 0.72],
  towerRed: [0.55, 0.08, 0.06],
};
// Lights: a channel at 1.0, so they ignore the tint. Never jittered or shaded.
const WIN = [1.0, 0.74, 0.42];
const WIN2 = [1.0, 0.84, 0.56];
const LAMP = [1.0, 0.86, 0.62];
const SODIUM = [1.0, 0.62, 0.28];
const WHITE = [0.9, 0.95, 1.0];
const RED = [1.0, 0.1, 0.06];
const GREEN = [0.2, 1.0, 0.45];
const HEAD = [1.0, 0.95, 0.82];
const TAIL = [1.0, 0.09, 0.05];
// a surface lit by a lamp beside it, painted by hand (light splats laid thin over the dark face)
const LIT_RED = [1.0, 0.4, 0.26];
const LIT_OCHRE = [1.0, 0.7, 0.34];
const LIT_WHITE = [1.0, 0.92, 0.8];
const LIT_SNOW = [1.0, 0.86, 0.66];

const hourOf = (ctx) => { const h = ctx.hour != null ? ctx.hour : 23; return ((h % 24) + 24) % 24; };
// The lights are part of the place; holdHours keeps the clock in the polar night, but a slot forced to
// day (slot=day in the address) draws the fjord plain.
function lightState(ctx) {
  const h = hourOf(ctx);
  const night = h >= 12 ? smooth(15.5, 17, h) : 1 - smooth(8.5, 10, h);
  return { on: night > 0.3, night };
}

// ---------------------------------------------------------------------------------------------
// Emitters: tagged, mirrored, and lights
// ---------------------------------------------------------------------------------------------
function wrapLike(out, fn) {
  fn.due = out.due; fn.ctx = out.ctx; fn.density = out.density; fn.detailK = out.detailK; fn.left = () => out.left();
  Object.defineProperty(fn, 'n', { get: () => out.n });
  Object.defineProperty(fn, 'limit', { get: () => out.limit, set: (v) => { out.limit = v; } });
  fn.q = (x, y, z, sx, sy, sz, c, o, q, kind) => fn(x, y, z, sx, sy, sz, c[0], c[1], c[2], o, q ? q[0] : 0, q ? q[1] : 0, q ? q[2] : 0, q ? q[3] : 1, kind);
  return fn;
}
// Every splat takes `move` unless it names its own (a cabin's smoke stays VAPOUR, its lamp CHASE).
const tags = new WeakMap();
function tagOut(out, move) {
  let m = tags.get(out);
  if (!m) { m = new Map(); tags.set(out, m); }
  let f = m.get(move);
  if (!f) {
    f = wrapLike(out, (x, y, z, sx, sy, sz, r, g, b, o = 1, qx = 0, qy = 0, qz = 0, qw = 1, kind = KIND.OTHER, mv = 0) => out(x, y, z, sx, sy, sz, r, g, b, o, qx, qy, qz, qw, kind, mv || move));
    m.set(move, f);
  }
  return f;
}
// mirrorOut(out): every splat standing above the water goes out as it is and again mirrored in the
// water plane (the same x and distance, y' = LV - (y - LV), so the image is right from every point of
// a pass): a natural splat darker and a little drawn out downward, STILL; a light as a softer image
// and a streak below it (the ripples), the streak longer the further off the light is. A chasing
// lamp's image chases with it; anything that lifts on the beat (chorus, grove) has a still image.
const mirrors = new WeakMap();
function mirrorOut(out) {
  let m = mirrors.get(out);
  if (m) return m;
  m = wrapLike(out, (x, y, z, sx, sy, sz, r, g, b, o = 1, qx = 0, qy = 0, qz = 0, qw = 1, kind = KIND.OTHER, mv = 0) => {
    const kept = out(x, y, z, sx, sy, sz, r, g, b, o, qx, qy, qz, qw, kind, mv);
    const h = y - LV;
    if (!kept || h < 0.05) return kept;
    const cls = mv & 15;
    const light = kind === KIND.LIGHT;
    const mi = cls === MOVE.CHASE || cls === MOVE.VAPOUR ? mv : light ? 0 : MOVE.STILL;
    if (light) {
      out(x, LV - h, z, sx * 1.05, sy * 1.25, sz, r, g, b, o * 0.6, -qx, qy, -qz, qw, KIND.LIGHT, mi);
      if (o > 0.5 && sx < 4) {
        const st = clamp(0.012 * -z, sy * 2.5, 45);
        out(x, LV - Math.max(h, 1.7 * st), z, Math.max(sx * 0.7, 0.04), st, sz, r, g, b, 0.32, 0, 0, 0, 1, KIND.LIGHT, mi);
      }
    } else {
      const k = 0.7;
      out(x, LV - h - sy * 0.12, z, sx * 1.03, sy * 1.15, sz * 1.03, r * k, g * k, b * k * 1.06, o, -qx, qy, -qz, qw, kind === KIND.SURREAL ? KIND.SURREAL : KIND.OTHER, mi);
    }
    return kept;
  });
  mirrors.set(out, m);
  return m;
}
function L(out, x, y, d, sx, sy, sz, c, o = 1, mv = 0) {
  return out(x, y, -d, sx, sy, sz, c[0], c[1], c[2], o, 0, 0, 0, 1, KIND.LIGHT, mv);
}
// A glowing point with a soft halo; r grows with distance so a far lamp stays a point.
function glow(out, x, y, d, c, r, halo = 0.16, mv = 0, hk = 4.5) {
  L(out, x, y, d, r, r, r, c, 1, mv);
  if (halo > 0) L(out, x, y, d + 0.1, r * hk, r * hk, r * 1.5, c, halo, mv);
}
const lampR = (d) => Math.max(0.07, 0.0009 * d);
// A pool of lamplight lying on the ground (or the deck, or the quay): flat and faint.
function pool(out, x, y, d, r, c, o = 0.1, mv = 0) {
  out(x, y + 0.04, -d, r, r * 0.03, r * 0.8, c[0], c[1], c[2], o, 0, 0, 0, 1, KIND.LIGHT, mv);
}
// A thin straight member that is a light-catching line (posts, rails): kit strut with a motion class.
function strutM(out, ax, ay, az, bx, by, bz, r, c, n, mv, kind = KIND.MAST) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz) || 1e-6;
  const q = quatXTo(dx / len, dy / len, dz / len), sl = (len / n) * 0.45;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    out(ax + dx * t, ay + dy * t, az + dz * t, sl, r, r, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], kind, mv);
  }
}
// Rotation whose columns are the unit vectors X, Y, Z (local x -> X, y -> Y, z -> Z), as [x, y, z, w].
function quatBasis(m00, m10, m20, m01, m11, m21, m02, m12, m22) {
  const tr = m00 + m11 + m22;
  if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); return [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s]; }
  if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); return [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
  if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); return [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s]; }
  const s = 2 * Math.sqrt(1 + m22 - m00 - m11); return [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s];
}
// A flat rectangle from corner o along unit vectors u and v (world: x, y, z = -d), U by V metres,
// tiled with flat overlapping splats about s across. colAt(a, b) -> colour or null (a hole).
function* quad(out, ox, oy, oz, ux, uy, uz, vx, vy, vz, U, V, s, colAt, kind = KIND.BUILDING, mv = 0) {
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const q = quatBasis(ux, uy, uz, vx, vy, vz, nx, ny, nz);
  const nu = Math.max(1, Math.round(U / (s * 1.4))), nv = Math.max(1, Math.round(V / (s * 1.4)));
  const su = (U / nu) * 0.64, sv = (V / nv) * 0.64, sn = Math.max(0.02, s * 0.1);
  for (let i = 0; i < nu; i++) {
    const a = (i + 0.5) / nu;
    for (let j = 0; j < nv; j++) {
      const b = (j + 0.5) / nv;
      const c = colAt(a, b);
      if (!c) continue;
      out(ox + ux * a * U + vx * b * V, oy + uy * a * U + vy * b * V, oz + uz * a * U + vz * b * V, su, sv, sn, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], kind, mv);
      if (out.due()) yield;
    }
  }
}
// A lit window seen from the line: four panes of light, a little proud of the wall.
function windowLit(out, x, y, d, w, h, c, mv = 0) {
  const sx = Math.max(0.05, w * 0.17), sy = Math.max(0.05, h * 0.17);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    L(out, x + (i - 0.5) * w * 0.5, y + (j - 0.5) * h * 0.5, d - 0.06, sx, sy, 0.03, c, 1, mv);
  }
}

// ---------------------------------------------------------------------------------------------
// The world: one pure layout of world x, hashed from the world seed and cached per world.
// ---------------------------------------------------------------------------------------------
const HCELL = 1300;           // harbours
const worlds = new Map();
function world(ctx) {
  const ws = worldSeed(ctx);
  let W = worlds.get(ws);
  if (W) return W;
  W = { ws, harbours: new Map() };
  worlds.set(ws, W);
  if (worlds.size > 6) worlds.delete(worlds.keys().next().value);
  return W;
}
function harbour(W, i) {
  let H = W.harbours.get(i);
  if (H !== undefined) return H;
  const r = makeRng(hashInts(W.ws, 300, i));
  H = null;
  if (r() < 0.45) {
    H = {
      i, cx: (i + 0.25 + 0.5 * r()) * HCELL, dq: 82 + 58 * r(), half: 48 + 40 * r(),
      boats: 2 + Math.floor(r() * 3), cabins: 3 + Math.floor(r() * 4), church: r() < 0.55, seed: hashInts(W.ws, 301, i),
    };
  }
  W.harbours.set(i, H);
  if (W.harbours.size > 300) W.harbours.delete(W.harbours.keys().next().value);
  return H;
}
// The near shore: the waterline's distance from the track, 52 to 230 m, pulled to the quay at a harbour.
const SH = { dn: 0, hw: 0, dq: 0 };
function shoreAt(W, wx, S = SH) {
  let d = 60 + 160 * Math.pow(noise1(wx / 1100, W.ws + 11), 1.5) + 26 * (noise1(wx / 190, W.ws + 12) - 0.5);
  let hw = 0, dq = 0;
  const i0 = Math.round(wx / HCELL);
  for (let i = i0 - 1; i <= i0 + 1; i++) {
    const H = harbour(W, i);
    if (!H) continue;
    const w = smooth(H.half + 150, H.half + 25, Math.abs(wx - H.cx));
    if (w > hw) { hw = w; dq = H.dq; }
  }
  if (hw > 0) d = lerp(d, dq, hw);
  S.dn = Math.max(52, d); S.hw = hw; S.dq = dq;
  return S;
}
// The road runs along the slope between the line and the water: low under the line where the slope
// is narrow, half way down it where it is wide (out of the blur under the window), and through a
// harbour along the back of the quay. S: the shore there (shoreAt).
function roadD(S) {
  const base = 36 + 0.5 * (S.dn - 52);
  return Math.min(S.hw > 0 ? lerp(base, S.dq - 30, S.hw) : base, S.dn - 12);
}
// A distance on open land at the shore S, u (0..1) along the land between the line's bank (m0)
// and the shore (m1 short of it), leaving `gap` either side of the road. -1 if there is none.
function landD(S, u, gap = 7, m0 = 34, m1 = 6) {
  const dr = roadD(S), a0 = m0, a1 = Math.max(m0, dr - gap), b0 = Math.max(m0, dr + gap), b1 = S.dn - m1;
  const la = Math.max(0, a1 - a0), lb = Math.max(0, b1 - b0), L = la + lb;
  if (L <= 1) return -1;
  const t = u * L;
  return t < la ? a0 + t : b0 + (t - la);
}
// keep d on the same side of the road as d0 was (at shore S), gap clear of it
function landClamp(S, d, side, gap = 7, m0 = 34, m1 = 6) {
  const dr = roadD(S);
  return side < 0 ? clamp(d, m0, Math.max(m0, dr - gap)) : clamp(d, dr + gap, Math.max(dr + gap, S.dn - m1));
}
// The slope from the line's shelf down to the water, concave: a steep bank under the line, then
// easing all the way to a flat foreshore, so that from the window every part of it is in view (a
// convex slope hides its lower half, with everything standing on it, behind its own brow).
function slopeY(dn, d) {
  const t = clamp((d - 6) / (dn - 6), 0, 1);
  return LV + (BENCH - LV) * Math.pow(1 - t, 2.4);
}
const QUAY_Y = LV + 2.2;
// Ground height at (wx, d) on the near side. Under water it is the water.
function groundAt(W, wx, d, S = shoreAt(W, wx)) {
  const dn = S.dn;
  if (d >= dn) return LV;
  let y = slopeY(dn, d);
  const u = clamp((dn - d) / (dn - 6), 0, 1);
  y += (noise2(wx / 33, d / 26, W.ws + 13) - 0.5) * 2.6 * 4 * u * (1 - u);
  const dr = roadD(S);
  const t = smooth(8, 3.8, Math.abs(d - dr));
  if (t > 0) y += (slopeY(dn, dr + 3) - y) * t;
  if (S.hw > 0 && d > S.dq - 34) {
    const tp = S.hw * smooth(S.dq - 34, S.dq - 22, d);
    if (tp > 0) y = Math.max(y, y + (QUAY_Y - y) * tp);
  }
  return y;
}
// A per-chunk table of the shore at every metre of x, for the fills (which ask at every splat).
function shoreTable(ctx, W, m = 30) {
  const n = Math.ceil(ctx.length + 2 * m) + 2;
  const dn = new Float32Array(n), hw = new Float32Array(n), dq = new Float32Array(n);
  for (let i = 0; i < n; i++) { shoreAt(W, ctx.x0 - m + i); dn[i] = SH.dn; hw[i] = SH.hw; dq[i] = SH.dq; }
  const S = { dn: 0, hw: 0, dq: 0 };
  return (x) => {
    const f = clamp(x + m, 0, n - 1.001), i = Math.floor(f), t = f - i;
    S.dn = dn[i] + (dn[i + 1] - dn[i]) * t; S.hw = hw[i] + (hw[i + 1] - hw[i]) * t; S.dq = dq[i] || dq[i + 1];
    return S;
  };
}

// ---------------------------------------------------------------------------------------------
// The mountain walls across the water. Three layers along world x: the fjord's far wall (its foot
// 1.5 to 2.9 km out), a second range at 4.7 to 7 km and a third at 8.8 to 11 km, each a face rising
// from the water to a crest, with stretches where it sinks into the sea (a sound opening, the fjord
// winding on behind). Each is a function of world x only, so every band draws its own part of it.
// ---------------------------------------------------------------------------------------------
const WP = { foot: 0, H: 0, run: 0, apRun: 0, apH: 0, dC: 0, e: 0, kr: 0 };
function wallAt(W, k, wx, P = WP) {
  const ws = W.ws + k * 977;
  let foot, H, kr, gap, emax;
  // summits: a slow swell, ridged noise for peaks and cols, and notches along the crest
  const rid = (t) => 1 - Math.abs(2 * t - 1);
  const rr = 0.4 * noise1(wx / (2300 + 900 * k), ws + 24) + 0.34 * rid(noise1(wx / (900 + 400 * k), ws + 25)) + 0.16 * rid(noise1(wx / (300 + 120 * k), ws + 26)) + 0.1 * noise1(wx / (70 + 40 * k), ws + 29);
  if (k === 0) {
    foot = 1550 + 1300 * noise1(wx / 4600, ws + 21) + 180 * (noise1(wx / 850, ws + 22) - 0.5);
    H = 280 + 1300 * rr * rr;
    kr = 0.5 + 0.4 * noise1(wx / 3300, ws + 27);
    // (the front wall opens every four to six kilometres, for a kilometre or so, on the ranges
    // behind: at 0.84 over wx / 2600 it stood unbroken for fifteen to thirty kilometres at a time)
    gap = smooth(0.64, 0.88, Math.max(noise1(wx / 1900, ws + 23), noise1(wx / 1500, ws + 30)));
    emax = 0.25;
  } else if (k === 1) {
    foot = 4700 + 2300 * noise1(wx / 7300, ws + 21);
    H = 650 + 1500 * rr * rr;
    kr = 0.65 + 0.4 * noise1(wx / 4100, ws + 27);
    gap = smooth(0.72, 0.93, noise1(wx / 3900, ws + 23));
    emax = 0.25;
  } else {
    foot = 8800 + 2200 * noise1(wx / 9500, ws + 21);
    H = 800 + 1700 * rr * rr;
    kr = 0.8 + 0.4 * noise1(wx / 5200, ws + 27);
    gap = smooth(0.72, 0.93, noise1(wx / 5200, ws + 23));
    emax = 0.21;
  }
  // a soft cap on the crest's elevation from the window, so the sky keeps its room for the aurora
  const Hm = (emax * foot + EYE_W) / (1 - emax * kr);
  H = Hm * Math.tanh(H / Hm) * (1 - gap);
  const ap = k === 0 ? smooth(0.42, 0.68, noise1(wx / 1300, ws + 28)) : 0;
  P.apRun = 170 * ap; P.apH = Math.min(42 * ap, H * 0.3);
  P.foot = foot; P.H = H; P.kr = kr; P.run = H * kr; P.dC = foot + P.run + P.apRun; P.e = (H - EYE_W) / P.dC;
  return P;
}
// The profile up a column, v = 0 at the water to 1 at the crest: height rises evenly with v, distance
// by the apron (a gentle talus with trees, where there is one) and then the face, steepest at the
// water and easing toward the crest (a glacial trough's wall).
function wallY(P, v) { return LV + P.H * v; }
function wallD(P, v) {
  const vA = P.H > 1 ? P.apH / P.H : 0;
  const ta = vA > 0 ? Math.min(1, v / vA) : 1;
  return P.foot + P.apRun * (1 - (1 - ta) * (1 - ta)) + P.run * (0.45 * v + 0.55 * Math.pow(v, 1.8));
}
// dd/dv
function wallDD(P, v) {
  const vA = P.H > 1 ? P.apH / P.H : 0;
  const ap = vA > 0 && v < vA ? P.apRun * 2 * (1 - v / vA) / vA : 0;
  return ap + P.run * (0.45 + 0.99 * Math.pow(Math.max(v, 1e-4), 0.8));
}

// What the wall is at (wx, v): how much snow lies there (0..1, a cover, not a switch: the colour
// is blended between rock and snow by it, so patch edges are soft at every distance) and the colour.
// The snow follows the rock. Across the face run buttresses and the couloirs between them, long down
// the fall line, bending as it wanders (u: x warped by height); the couloirs fill with snow and
// widen into fans toward the foot. The strata dip, and their ledges hold thin broken lines of snow.
// Steep ground carries only streaks down the fall line; gentle ground holds it. Above a wandering
// snow line it is nearly continuous, bar the steepest buttress crests. The rock itself has a tone:
// buttress crests a little lighter, wet streaks down the fall line darker, the strata banded.
const WC = [0, 0, 0];
// value noise turned off the axes, so nothing on the wall lines up with x or with height
const rn2 = (a, b, seed) => noise2(a * 0.8 + b * 0.6, b * 0.8 - a * 0.6, seed);
const rid = (t) => 1 - Math.abs(2 * t - 1);
function wallColour(W, k, wx, v, theta, ny, P, c = WC) {
  const ws = W.ws + k * 977, yh = P.H * v;
  const vA = P.apH / Math.max(1, P.H);
  let snow, rk = 1;
  if (v < vA) snow = 0.8 + 0.5 * (noise2(wx / 30, yh / 6, ws + 37) - 0.5);       // the apron: snow among trees
  else {
    const hg = yh - P.apH, Hf = Math.max(1, P.H - P.apH);
    // the fall-line coordinate: x bent by a slow wander with height
    const u = wx + 110 * (noise2(wx / 900, yh / 320, ws + 50) - 0.5) + 35 * (noise2(wx / 260, yh / 110, ws + 51) - 0.5);
    // buttresses (high) and couloirs (low): long down the fall line, two octaves
    const ribs = 0.62 * noise2(u / 190, yh / 700, ws + 52) + 0.38 * noise2(u / 70, yh / 240, ws + 53);
    const low = smooth(Hf * 0.55, 0, hg);
    // the dipping strata: a bedding coordinate along the dip, which itself varies along the wall
    const dip = 0.35 * (noise1(wx / 2600, ws + 36) - 0.5) + 0.18 * (noise1(wx / 520, ws + 49) - 0.5);
    const bw = yh + dip * wx + 9 * (noise2(wx / 140, yh / 60, ws + 57) - 0.5);
    // local steepness: the profile's, steeper on buttresses, and a little texture
    const tx = 0.6 * rn2(wx / 120, yh / 70, ws + 45) + 0.4 * rn2(wx / 40, yh / 24, ws + 46);
    const th = theta + 70 * (ribs - 0.5) + 34 * (tx - 0.5);
    snow = smooth(52, 38, th);
    // couloirs: snow in the troughs, the fan wider toward the foot, ragged at its edges
    const cq = ribs + 0.06 * (tx - 0.5);
    snow += smooth(0.33 + 0.035 * low, 0.27 + 0.015 * low, cq) * smooth(8, 50, hg);
    // the big couloirs: a few deep chutes from the snow line to the foot, bending with u, a fan below
    const ch = Math.abs(noise1(u / 300, ws + 59) - 0.5);
    snow += smooth(0.035 + 0.025 * low, 0.012 + 0.01 * low, ch + 0.02 * (tx - 0.5)) * smooth(0.25, 0.45, noise1(wx / 1300, ws + 60)) * smooth(8, 50, hg);
    // ledges along the bedding, broken; none on the steepest rock
    const lg = rid(noise2(wx / 520, bw / 34, ws + 54));
    snow += 0.85 * smooth(0.84, 0.94, lg) * smooth(0.5, 0.66, noise2(wx / 170, bw / 60, ws + 47)) * smooth(80, 62, th);
    // streaks down steep ground: thin, partial
    const sk = noise2(u / 7, yh / 90, ws + 55);
    snow += 0.45 * smooth(0.7, 0.86, sk) * smooth(40, 60, th);
    // the snow line: above it, snow nearly everywhere but the steepest crests
    const sl = Hf * (0.6 + 0.36 * (noise1(wx / 1700, ws + 30) - 0.5)) + 90 * (noise2(wx / 330, yh / 200, ws + 31) - 0.5);
    snow += (0.5 - 0.9 * smooth(0.6, 0.74, ribs + 0.08 * (tx - 0.5))) * smooth(sl - 30, sl + 90, hg);
    // small outcrops through the upper snow, long down the fall line
    snow -= 0.7 * smooth(0.7, 0.8, noise2(u / 45, yh / 70, ws + 61)) * smooth(sl - 30, sl + 90, hg);
    // the sea cliff at the foot, washed bare
    snow -= 0.7 * smooth(55, 6, hg);
    // the rock's own tone
    rk = (0.8 + 0.55 * smooth(0.5, 0.8, ribs)) * (1 - 0.45 * smooth(0.68, 0.84, noise2(u / 11, yh / 160, ws + 56)))
      * (0.88 + 0.24 * noise2(wx / 300, bw / 11, ws + 58));
  }
  const f = smooth(0.3, 0.72, snow);
  const kk = 0.66 + 0.34 * ny;
  const g = 0.4 * ny * smooth(0.35, 0.75, noise1(wx / 3400, ws + 39));
  for (let i = 0; i < 3; i++) {
    const sc = (C.snowWall[i] + (C.snowGreen[i] - C.snowWall[i]) * g) * kk;
    c[i] = C.rock[i] * rk + (sc - C.rock[i] * rk) * f;
  }
  return snow;
}

// How bright the wall's image in the water is at the point (wx, y, d) of the wall: the water's
// reflectance where the sight line meets it (Fresnel: the further out, the more it mirrors, so the
// image brightens toward the far shore), broken by bands of ripple across the image (in the log of
// that distance, so they crowd together into the distance as real ripple bands do), each band
// itself broken along the shore.
function mirrorK(W, wx, y, d) {
  const dw = d * EYE_W / (EYE_W + Math.max(0, y - LV));
  const sd = EYE_W / Math.hypot(EYE_W, dw);
  const R = 0.02 + 0.98 * Math.pow(1 - sd, 5);
  const band = noise2(wx / 380, 16 * Math.log(dw), W.ws + 62);
  const rb = 0.66 + 0.4 * smooth(0.3, 0.62, band + 0.25 * (noise2(wx / 60, 40 * Math.log(dw), W.ws + 63) - 0.5));
  return (0.6 + 0.4 * R) * rb;
}
const NV = 24;                 // steps up a column for its arc-length table
const FE = 1.6;                // a face splat is this many times longer down the fall line than across
const OV = 40;                 // metres a face is drawn past its band's edge (the next band overlaps it)
// The visible area (m^2) of layer k's face inside [dLo, dHi], and its mean distance, from columns cs
// apart: what the face pass spends its splats on.
function faceArea(ctx, W, k, dLo, dHi, hide) {
  const cs = ctx.length / 100, P = {};
  let A = 0, Ad = 0;
  const ys = new Float64Array(NV + 1), ds = new Float64Array(NV + 1);
  for (let i = 0; i < 100; i++) {
    const wx = ctx.x0 + (i + 0.5) * cs;
    wallAt(W, k, wx, P);
    if (P.H < 20) continue;
    if (hide) hide.col(wx, P);
    for (let j = 0; j <= NV; j++) { const v = j / NV; ys[j] = wallY(P, v); ds[j] = wallD(P, v); }
    for (let j = 0; j < NV; j++) {
      const dm = (ds[j] + ds[j + 1]) / 2, ym = (ys[j] + ys[j + 1]) / 2;
      if (dm < dLo - OV || dm > dHi + OV) continue;
      if (hide && hide.test(ym, dm)) continue;
      const a = Math.hypot(ys[j + 1] - ys[j], ds[j + 1] - ds[j]) * cs;
      A += a; Ad += a * dm;
    }
  }
  return { A, d: A > 0 ? Ad / A : (dLo + dHi) / 2 };
}
// One layer's face inside [dLo, dHi]: columns of flat splats lying in the face, long down the fall
// line and narrow across it, neighbours overlapping (centres 1.4 radii apart) at every budget, the
// top row shortened so nothing stands above the crest, and a thin line along the crest itself,
// joined column to column, so the skyline is clean. `n` is how many splats to spend; mirror draws the
// image in the water instead (coarser, darker, a little longer).
function* wallFace(ctx, out, W, k, dLo, dHi, n, opts = {}) {
  const mirror = !!opts.mirror, hide = opts.hide || null;
  const est = opts.area || faceArea(ctx, W, k, dLo, dHi, hide);
  if (est.A <= 0 || n < 20) return;
  const fe = mirror ? FE * 1.25 : FE;
  const s = Math.max(Math.sqrt(est.A / (fe * n)), 0.0006 * est.d);
  const fs = s * fe;
  const P = {}, P2 = {};
  const ys = new Float64Array(NV + 1), ds = new Float64Array(NV + 1), arc = new Float64Array(NV + 1);
  const i0 = Math.floor(ctx.x0 / s), i1 = Math.ceil((ctx.x0 + ctx.length) / s);
  const c = [0, 0, 0];
  for (let i = i0; i <= i1; i++) {
    const wx = (i + 0.5) * s, x = wx - ctx.x0;
    if (x < 0 || x >= ctx.length) continue;
    wallAt(W, k, wx, P);
    if (P.H < 20) continue;
    if (hide) hide.col(wx, P);
    arc[0] = 0;
    for (let j = 0; j <= NV; j++) { const v = j / NV; ys[j] = wallY(P, v); ds[j] = wallD(P, v); if (j) arc[j] = arc[j - 1] + Math.hypot(ys[j] - ys[j - 1], ds[j] - ds[j - 1]); }
    const total = arc[NV], m = Math.max(1, Math.round(total / fs)), fse = total / m;
    let j = 0;
    // each splat shaken off the grid of columns and rows, so no edge on the face steps
    const jr = makeRng(hashInts(W.ws, 470 + k, i));
    j = 0;
    for (let r = 0; r < m; r++) {
      const a = clamp((r + 0.5 + (r < m - 1 ? 0.7 : 0) * (jr() - 0.5)) * fse, 0, total);
      const xj = clamp(x + 0.7 * (jr() - 0.5) * s, -4, ctx.length + 4) - x;
      while (j < NV - 1 && arc[j + 1] < a) j++;
      while (j > 0 && arc[j] > a) j--;
      const v = (j + (a - arc[j]) / Math.max(1e-6, arc[j + 1] - arc[j])) / NV;
      const y = wallY(P, v), d = wallD(P, v);
      if (d < dLo - OV || d > dHi + OV) continue;
      if (hide && hide.test(y, d)) continue;
      const dy = P.H, dd = wallDD(P, v), len = Math.hypot(dy, dd);
      const theta = Math.atan2(dy, dd) * 57.2958, ny = dd / len;
      const phi = Math.atan2(-dd / len, dy / len);
      let qx = Math.sin(phi / 2);
      const qw = Math.cos(phi / 2);
      let sf = 0.7 * fse;
      if (r >= m - 2) sf = Math.min(sf, (total - a) / 1.7);
      wallColour(W, k, wx + xj, v, theta, ny, P, c);
      if (mirror) {
        const mk = mirrorK(W, wx + xj, y, d);
        out(x + xj, 2 * LV - y - sf * 0.15, -d, s * 0.72, sf * 1.12, s * 0.12, c[0] * mk, c[1] * mk, c[2] * mk * 1.04, 1, -qx, 0, 0, qw, KIND.GROUND, MOVE.STILL);
      } else {
        out(x + xj, y, -d, s * 0.72, sf, s * 0.12, c[0], c[1], c[2], 1, qx, 0, 0, qw, KIND.GROUND);
      }
      if (out.due()) yield;
    }
    // the crest, joined to the next column's
    const dC = P.dC;
    if (dC < dLo - OV || dC > dHi + OV) continue;
    const yC = LV + P.H;
    if (hide && hide.test(yC, dC)) continue;
    wallAt(W, k, wx + s, P2);
    if (P2.H < 20) continue;
    const yC2 = LV + P2.H, dC2 = P2.dC;
    const snowTop = wallColour(W, k, wx, 0.99, 45, 0.7, P, c);
    if (snowTop <= 0.5) { c[0] = C.rockDark[0]; c[1] = C.rockDark[1]; c[2] = C.rockDark[2]; }
    const ex = s, ey = yC2 - yC, ez = -(dC2 - dC), el = Math.hypot(ex, ey, ez);
    const q = quatXTo(ex / el, ey / el, ez / el), th = 0.32 * s;
    for (const t of [0.25, 0.75]) {
      const yy = yC + ey * t - th;
      if (mirror) out(x + ex * t, 2 * LV - yy, -(dC + (dC2 - dC) * t), 0.34 * el, th, th, c[0] * 0.6, c[1] * 0.6, c[2] * 0.63, 1, q[0], -q[1], q[2], q[3], KIND.GROUND, MOVE.STILL);
      else out(x + ex * t, yy, -(dC + (dC2 - dC) * t), 0.34 * el, th, th, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], KIND.GROUND);
    }
  }
}
// The frozen waterfalls: pale streaks of ice down the faces, a fan at the foot. Drawn on their own
// (not left to the face's grid), so they show at every budget.
const FALL = 560;
function iceFall(W, k, i) {
  const r = makeRng(hashInts(W.ws, 400 + k, i));
  if (r() > (k === 0 ? 0.55 : 0.3)) return null;
  return { wx: (i + 0.2 + 0.6 * r()) * FALL, top: 0.3 + 0.55 * r(), w: 5 + 9 * r(), salt: Math.floor(r() * 9999), up: r() };
}
function* iceFalls(ctx, out, W, k, dLo, dHi, s, mirror, upward = 0) {
  const P = {};
  for (const { i } of cellsAround(ctx, FALL, FALL)) {
    const F = iceFall(W, k, i);
    if (!F) continue;
    wallAt(W, k, F.wx, P);
    if (P.H < 160) continue;
    const vA = P.apH / P.H;
    // logic: now and then a fall freezes running upward, out of the crest and on into the sky
    const up = upward > 0 && F.up < 0.45 * upward;
    const top = up ? 1 : F.top, arcLen = P.H * 1.25 * top, fs = Math.max(s * 1.5, 3);
    const m = Math.max(3, Math.round(arcLen / fs));
    for (let r = 0; r < m; r++) {
      const v = vA + (top - vA) * (r + 0.5) / m;
      const wob = 14 * (noise1(v * 5, F.salt) - 0.5);
      const x = F.wx + wob - ctx.x0;
      if (x < -20 || x > ctx.length + 20) continue;
      const y = wallY(P, v), d = wallD(P, v) - 2;
      if (d < dLo - OV || d > dHi + OV) continue;
      const dd = wallDD(P, v), len = Math.hypot(P.H, dd), phi = Math.atan2(-dd / len, P.H / len);
      const fan = 1 + 2.2 * smooth(vA + 0.08, vA, v);
      const w = Math.max(F.w * 0.34 * fan, s * 0.5), sl = (P.H * (top - vA) / m) * 0.75 * len / P.H;
      const k2 = 0.8 + 0.2 * (dd / len);
      const cc = [C.ice[0] * k2, C.ice[1] * k2, C.ice[2] * k2];
      const qx = Math.sin(phi / 2), qw = Math.cos(phi / 2);
      if (mirror) out(x, 2 * LV - y, -d, w, sl * 1.1, 0.4, cc[0] * 0.55, cc[1] * 0.56, cc[2] * 0.6, 1, -qx, 0, 0, qw, KIND.GROUND, MOVE.STILL);
      else out(x, y, -d, w, sl, 0.4, cc[0], cc[1], cc[2], 1, qx, 0, 0, qw, KIND.GROUND);
    }
    if (up && !mirror) {
      // the frozen jet rising from the crest: a narrowing column of ice that leans and curls over
      const yC = LV + P.H, dC = P.dC, hgt = P.H * (0.5 + 0.6 * upward);
      const m2 = Math.max(6, Math.round(hgt / fs));
      for (let r = 0; r < m2; r++) {
        const t = (r + 0.5) / m2;
        const x = F.wx - ctx.x0 + 60 * t * t * (F.up < 0.2 ? -1 : 1), y = yC + hgt * (Math.sin(t * 1.4) / Math.sin(1.4));
        if (x < -20 || x > ctx.length + 20) continue;
        const w = Math.max(F.w * 0.3 * (1 - 0.6 * t), s * 0.4);
        out(x, y, -dC, w, hgt / m2 * 0.75, w, C.ice[0], C.ice[1], C.ice[2], 1, 0, 0, 0, 1, KIND.SURREAL);
        // lit from within, the aurora's green-blue in the ice, so it reads against the night sky
        out(x, y, -dC + 0.5, w * 1.6, hgt / m2 * 0.8, w * 1.2, 0.55, 0.92, 1.0, 0.45, 0, 0, 0, 1, KIND.LIGHT);
      }
    }
    if (out.due()) yield;
  }
}
// Spruce and birch on the apron at the wall's foot: dark narrow cones on the snow, and their image.
function* apronTrees(ctx, out, W, dLo, dHi, n) {
  const P = {}, rng = makeRng(hashInts(W.ws, 450, ctx.index));
  if (n < 10) return;
  // the aprons' length in this chunk
  let len = 0;
  for (let i = 0; i < 60; i++) { wallAt(W, 0, ctx.x0 + (i + 0.5) * ctx.length / 60, P); if (P.apH > 4 && P.H > 20) len += ctx.length / 60; }
  if (len <= 0) return;
  const per = n / 2 / len;                 // trees a metre of apron (half the splats go to the images)
  const step = 1 / Math.max(per, 1e-3);
  for (let x = rng() * step; x < ctx.length; x += step) {
    const wx = ctx.x0 + x;
    wallAt(W, 0, wx, P);
    if (P.apH < 4 || P.H < 20) continue;
    const vA = P.apH / P.H;
    const v = vA * Math.pow(rng(), 0.7) * 0.95;
    const y = wallY(P, v), d = wallD(P, v);
    if (d < dLo - OV || d > dHi + OV) continue;
    const h = 10 + 9 * rng(), w = h * 0.2;
    const birch = rng() < 0.3;
    const c = birch ? [0.12, 0.1, 0.09] : C.spruce;
    out(x, y + h * 0.45, -d, w, h * 0.5, w, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.TREE, MOVE.STILL);
    out(x, 2 * LV - y - h * 0.45, -d, w, h * 0.55, w, c[0] * 0.6, c[1] * 0.6, c[2] * 0.6, 1, 0, 0, 0, 1, KIND.TREE, MOVE.STILL);
    if (out.due()) yield;
  }
}
// The sight-line cull for the ranges behind: a point of layer k is left out only when the layers in
// front hide it along every sight line the window can look along, from square on to 42 degrees
// either side (the frame's own half width is 40), spaced so that where they cross the front wall
// they are under 150 m apart and no opening in it can slip between two of them. Worked out once per
// column of the face, at three distances up it (its foot, half way, its crest): the lowest
// elevation from the eye that still shows. A point is then one comparison.
const TMAX = 0.9;
function makeHide(ctx, W, k) {
  const step = 25, m = TMAX * 14000 + 300, xa = ctx.x0 - m, n = Math.ceil((ctx.length + 2 * m) / step) + 2;
  const E = [], D = [], P = {};
  for (let j = 0; j < k; j++) {
    const e = new Float32Array(n), dc = new Float32Array(n);
    for (let i = 0; i < n; i++) { wallAt(W, j, xa + i * step, P); e[i] = P.H < 20 ? -1 : P.e; dc[i] = P.dC; }
    E.push(e); D.push(dc);
  }
  const at = (arr, wx) => { const f = clamp((wx - xa) / step, 0, n - 1.001), i = Math.floor(f), t = f - i; return arr[i] + (arr[i + 1] - arr[i]) * t; };
  // the lowest elevation (y - EYE) / d at which a point at (wx, d) shows along some sight line
  const thr = (wx, d) => {
    const gapD = d - at(D[0], wx);
    const nT = clamp(Math.ceil(TMAX * Math.max(gapD, 0) / 150), 1, 80);
    let lo = Infinity;
    for (let s = 0; s <= 2 * nT; s++) {
      const t = s === 0 ? 0 : (s & 1 ? 1 : -1) * TMAX * Math.ceil(s / 2) / nT;
      let occ = -1;
      for (let j = 0; j < k; j++) occ = Math.max(occ, at(E[j], wx - (d - at(D[j], wx)) * t));
      if (occ < lo) { lo = occ; if (lo <= -1) break; }
    }
    return lo - 0.004;
  };
  const T = [0, 0, 0], Dd = [0, 0, 0];
  let on = false;
  return {
    // set up for one column of layer k at wx (its profile in P)
    col(wx, Pc) {
      Dd[0] = Pc.foot; Dd[1] = wallD(Pc, 0.5); Dd[2] = Pc.dC;
      for (let i = 0; i < 3; i++) T[i] = thr(wx, Dd[i]);
      on = T[0] > -1 || T[1] > -1 || T[2] > -1;
    },
    // is the point (y, d) of that column hidden?
    test(y, d) {
      if (!on) return false;
      const e = (y - EYE) / d;
      const t = d <= Dd[1] ? T[0] + (T[1] - T[0]) * clamp((d - Dd[0]) / Math.max(1, Dd[1] - Dd[0]), 0, 1)
        : T[1] + (T[2] - T[1]) * clamp((d - Dd[1]) / Math.max(1, Dd[2] - Dd[1]), 0, 1);
      return e < t;
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Buildings and boats
// ---------------------------------------------------------------------------------------------
// The splat size for a building face at distance d.
const faceS = (out, d) => Math.max(0.12, detail(out, d, 1.1));
// A timber cabin, its front to the line: walls (front and both ends), a pitched roof deep in snow
// (looked down on from the line, the roof is what the night shows), lit windows with the wall and
// the snow lit round them, a lamp by the door, a chimney with smoke, and posts under it where it
// stands out over the water (a rorbu). o: { w, dep, h, base, wall, lit (wall-light colour), stilts,
//   grd (ground or water height under it), rng, on (lights), litShare, kind, door }
function* cabin(ctx, out, x, d, o) {
  const rng = o.rng, w = o.w, dep = o.dep, h = o.h, rh = o.rh || dep * 0.42, base = o.base;
  const s = faceS(out, d), kind = o.kind != null ? o.kind : KIND.BUILDING;
  const dF = d - dep / 2;
  const cols = Math.max(1, Math.floor(w / 2.7));
  const lit = [];
  for (let i = 0; i < cols; i++) lit.push(o.on && rng() < (o.litShare != null ? o.litShare : 0.7));
  const endLit = [o.on && rng() < 0.5, o.on && rng() < 0.5];
  const glass = [0.04, 0.05, 0.07];
  const winAt = (a, yy) => {
    const f = a * cols - Math.floor(a * cols);
    return yy > h * 0.38 && yy < h * 0.38 + 1.15 && f > 0.33 && f < 0.67;
  };
  const wallF = mul3(o.wall, 0.82), wallW = mul3(o.wall, 1.0), wallE = mul3(o.wall, 0.58);
  // front
  yield* quad(out, x - w / 2, base, -dF, 1, 0, 0, 0, 1, 0, w, h, s, (a, b) => {
    const yy = b * h;
    if (winAt(a, yy)) return glass;
    return mul3(wallF, b > 0.9 ? 0.7 : 0.94 + 0.1 * b);
  }, kind);
  // the ends, with their gables
  for (const sg of [-1, 1]) {
    const col = sg < 0 ? wallW : wallE;
    yield* quad(out, x + sg * w / 2, base, -(d + dep / 2), 0, 0, 1, 0, 1, 0, dep, h + rh, s, (a, b) => {
      const yy = b * (h + rh);
      if (yy > h && Math.abs(a - 0.5) * 2 > 1 - (yy - h) / rh) return null;
      if (Math.abs(a - 0.5) < 0.12 && yy > h * 0.38 && yy < h * 0.38 + 1.1) return glass;
      return mul3(col, 0.92 + 0.1 * b);
    }, kind);
  }
  // the roof's front pitch, under snow; a dark fascia along the eaves
  const ov = 0.35, slopeD = dep / 2 + ov, slopeLen = Math.hypot(rh + 0.15, slopeD);
  const vy = (rh + 0.15) / slopeLen, vz = -slopeD / slopeLen;
  yield* quad(out, x - w / 2 - ov, base + h - 0.15, -(dF - ov), 1, 0, 0, 0, vy, vz, w + 2 * ov, slopeLen, s, (a, b) => {
    const k = 0.9 + 0.1 * b + 0.06 * (noise1(a * 7 + x, 5) - 0.5);
    return b < 0.06 ? [0.08, 0.07, 0.07] : mul3(C.snow, k * 0.97);
  }, kind);
  // the ridge's snow, a little proud, so the roof has an edge seen from the side
  strut(out, x - w / 2 - ov, base + h + rh + 0.12, -d, x + w / 2 + ov, base + h + rh + 0.12, -d, Math.max(0.12, s * 0.6), mul3(C.snow, 0.9), Math.max(2, Math.round(w / (s * 2))), 1, kind);
  // the floor beam, and posts under it down to the water or the rocks
  strut(out, x - w / 2, base - 0.1, -(dF + 0.1), x + w / 2, base - 0.1, -(dF + 0.1), Math.max(0.1, s * 0.4), C.timber, Math.max(2, Math.round(w / (s * 2))), 1, kind);
  if (o.stilts) {
    const pr = Math.max(0.08, 0.0006 * d);
    for (let px = -w / 2 + 0.4; px <= w / 2 - 0.3; px += 2.2) {
      for (const pd of [dF + 0.3, d + 0.6]) {
        const g = o.grd(x + px, pd);
        if (base - g > 0.3) strut(out, x + px, g - 0.3, -pd, x + px, base, -pd, pr, C.timber, Math.max(1, Math.round((base - g) / 1.6)), 1, kind);
      }
    }
  }
  // a chimney through the snow, and smoke drifting from it
  if (o.chimney !== false) {
    const cx = x + (rng() < 0.5 ? -1 : 1) * w * 0.28, cy = base + h + rh * 0.55;
    for (let k = 0; k < 3; k++) out(cx, cy + k * 0.45, -(d - dep * 0.12), 0.32, 0.28, 0.32, 0.14, 0.12, 0.11, 1, 0, 0, 0, 1, kind);
    if (o.on) {
      for (let k = 0; k < 4; k++) {
        const t = k + rng();
        out(cx + t * 0.9, cy + 1.6 + t * 1.4, -(d - dep * 0.12), 0.45 + t * 0.35, 0.4 + t * 0.3, 0.45 + t * 0.3, C.smoke[0], C.smoke[1], C.smoke[2], 0.32 - k * 0.06, 0, 0, 0, 1, KIND.OTHER, MOVE.VAPOUR);
      }
    }
  }
  if (out.due()) yield;
  if (!o.on) return;
  // the lights: windows, the wall and the snow lit round them, the lamp by the door
  const litC = o.lit || LIT_RED;
  for (let i = 0; i < cols; i++) {
    if (!lit[i]) continue;
    const wx = x - w / 2 + (i + 0.5) * w / cols, wy = base + h * 0.38 + 0.57;
    windowLit(out, wx, wy, dF, 0.95, 1.1, i % 3 === 1 ? WIN2 : WIN);
    L(out, wx, wy - 0.1, dF - 0.03, 1.2, 1.05, 0.05, litC, 0.16);
    pool(out, wx, o.grd(wx, dF - 2.5), dF - 2.8, 2.6, LIT_SNOW, 0.09);
  }
  for (const sg of [-1, 1]) {
    if (!endLit[(sg + 1) / 2]) continue;
    const ex = x + sg * (w / 2 + 0.06), wy = base + h * 0.38 + 0.55;
    for (let j = 0; j < 2; j++) for (let k2 = 0; k2 < 2; k2++) L(out, ex, wy + (j - 0.5) * 0.55, d + (k2 - 0.5) * 0.5, 0.03, 0.17, 0.17, WIN, 1);
  }
  const dx = x + (o.door != null ? o.door : 0.3) * w, dy = base + 2.35;
  glow(out, dx, dy, dF - 0.3, LAMP, 0.11, 0.22);
  L(out, dx, dy - 0.6, dF - 0.04, 1.4, 1.3, 0.05, litC, 0.3);
  pool(out, dx, o.grd(dx, dF - 3), dF - 3.2, 3.6, LIT_SNOW, 0.13);
}

// A fishing boat, moored or lying still on the water: a hull whose side faces the line, a deck, a
// wheelhouse with lit windows, a mast with its masthead light and the deck floodlights, and the
// side light that faces the window. Rigid: every natural splat MOVE.STILL. dir: +1 bow to +x.
function* fishingBoat(ctx, out0, x, d, len, dir, rng, Ls, kind = KIND.OTHER) {
  const out = tagOut(out0, MOVE.STILL);
  const s = faceS(out0, d) * 0.85, beam = len * 0.3, dS = d - beam / 2;
  const hc = [C.hull, C.hullBlue, C.hullRed, C.hullWhite][Math.floor(rng() * 4)];
  const fb = 1.5 + len * 0.03;     // freeboard
  // the hull's side: sheer rising to the bow, the stem raked, the stern square
  yield* quad(out, x - len / 2, LV - 0.3, -dS, 1, 0, 0, 0, 1, 0, len, fb + 1.2, s, (a, b) => {
    const t = dir > 0 ? a : 1 - a;                 // 0 stern .. 1 bow
    const top = (fb + 0.3 + 0.9 * t * t) / (fb + 1.2);
    if (b > top) return null;
    if (t > 0.86 && b < (t - 0.86) / 0.14 * 0.8) return null;     // the raked stem
    return b > top - 0.12 ? [0.6, 0.6, 0.58] : mul3(hc, 0.9 + 0.15 * b);
  }, kind);
  // the deck, seen from above the line
  const dk = [0.2, 0.2, 0.21];
  yield* quad(out, x - len * 0.46, LV + fb + 0.1, -(dS + 0.2), 1, 0, 0, 0, 0, -1, len * 0.86, beam - 0.4, s, () => dk, kind);
  // the wheelhouse, aft of midships
  const wx = x - dir * len * 0.18, ww = len * 0.22, wh = 2.3, wd = beam * 0.7;
  yield* quad(out, wx - ww / 2, LV + fb, -(d - wd / 2), 1, 0, 0, 0, 1, 0, ww, wh, s, (a, b) => (b > 0.45 && b < 0.8 && Math.abs(a - 0.5) < 0.42 ? [0.05, 0.06, 0.08] : [0.66, 0.66, 0.64]), kind);
  yield* quad(out, wx - ww / 2 - 0.15, LV + fb + wh, -(d - wd / 2 - 0.15), 1, 0, 0, 0, 0, -1, ww + 0.3, wd + 0.3, s, () => mul3(C.snow, 0.85), kind);
  // the mast and its yard
  const mx = x + dir * len * 0.12, mtop = LV + fb + 6.5 + len * 0.15;
  const mr = Math.max(0.07, 0.0006 * d);
  strut(out, mx, LV + fb, -d, mx, mtop, -d, mr, C.steel, 4, 1, kind);
  strut(out, mx, mtop - 2.2, -(d - 1.6), mx, mtop - 2.2, -(d + 1.6), mr * 0.8, C.steel, 2, 1, kind);
  if (out.due()) yield;
  if (!Ls.on) return;
  // the lights (plain lights: they keep the beat)
  for (let i = 0; i < 3; i++) windowLit(out0, wx - ww * 0.3 + i * ww * 0.3, LV + fb + wh * 0.62, d - wd / 2, ww * 0.22, wh * 0.3, WIN2);
  glow(out0, mx, mtop + 0.2, d, WHITE, Math.max(0.1, lampR(d)), 0.2);
  // the wheelhouse's white front in the light of its own windows, the light they throw on the
  // deck before it, and the sheer strake catching the lamps ashore: by night a boat with only
  // its lamps lit was three dots over a black gap in the harbour
  L(out0, wx, LV + fb + wh * 0.5, d - wd / 2 - 0.04, ww * 0.5, wh * 0.46, 0.04, LIT_WHITE, 0.3);
  L(out0, wx + dir * ww * 0.9, LV + fb + 0.2, dS + 0.8, ww * 0.7, 0.05, beam * 0.3, LIT_SNOW, 0.3);
  for (let i = 0; i < 4; i++) {
    const t = (i + 0.5) / 4, tt = dir > 0 ? t : 1 - t;
    L(out0, x - len / 2 + t * len, LV - 0.3 + fb + 0.25 + 0.9 * tt * tt, dS - 0.05, len * 0.12, 0.09, 0.04, LIT_WHITE, 0.4);
  }
  const dl = rng() < 0.6;
  if (dl) {
    // the deck floodlights, and the deck and hull lit under them
    glow(out0, mx - dir * 0.4, mtop - 2.4, d - 0.4, WHITE, Math.max(0.13, lampR(d) * 1.2), 0.3);
    L(out0, x - dir * len * 0.05, LV + fb + 0.25, dS + 1, len * 0.28, 0.12, beam * 0.3, LIT_WHITE, 0.32);
    L(out0, x - dir * len * 0.05, LV + fb * 0.6, dS - 0.05, len * 0.3, fb * 0.35, 0.05, LIT_WHITE, 0.14);
  }
  glow(out0, x + dir * len * 0.3, LV + fb + wh * 0.9, dS - 0.1, dir > 0 ? GREEN : RED, Math.max(0.08, lampR(d) * 0.8), 0.18);
  glow(out0, x - dir * len * 0.48, LV + fb + 0.8, d, WHITE, Math.max(0.07, lampR(d) * 0.7), 0.12);
}

// A drying rack for stockfish (a hjell): A-frames along the line, a ridge pole, rails either side,
// and on some the fish hanging in pairs. Thin poles as struts sized from the distance: a lattice of
// dark lines against the snow. y0(x, d) gives the ground.
function* rack(ctx, out0, xa, len, d, y0f, fish, rng) {
  const out = tagOut(out0, MOVE.STILL);
  const r = Math.max(0.07, 0.0008 * d), H = 4.4, half = 1.7, step = 3.2;
  const nF = Math.max(2, Math.round(len / step));
  const tops = [];
  for (let i = 0; i <= nF; i++) {
    const x = xa + i * len / nF, g = y0f(x, d);
    tops.push([x, g + H]);
    strut(out, x, g - 0.2, -(d - half), x, g + H, -d, r, C.timber, 3, 1);
    strut(out, x, g - 0.2, -(d + half), x, g + H, -d, r, C.timber, 3, 1);
  }
  for (let i = 0; i < nF; i++) {
    const [ax, ay] = tops[i], [bx, by] = tops[i + 1];
    strut(out, ax, ay, -d, bx, by, -d, r * 1.1, C.timber, 2, 1);
    strut(out, ax, ay + r * 1.6, -d, bx, by + r * 1.6, -d, r * 1.1, mul3(C.snow, 0.9), 2, 1, KIND.OTHER);
    for (const f of [0.55, 0.78]) {
      for (const sg of [-1, 1]) {
        const dd = d + sg * half * (1 - f);
        strut(out, ax, ay - H * (1 - f), -dd, bx, by - H * (1 - f), -dd, r * 0.9, C.timber, 2, 1);
      }
    }
    if (out.due()) yield;
  }
  if (!fish) return;
  // the fish: pairs hung over the camera-side rails, every half metre or so
  const fsp = 0.5 / Math.min(1, Math.sqrt(out0.density));
  for (const f of [0.55, 0.78]) {
    const dd = d - half * (1 - f) - 0.12;
    for (let x = xa + 0.3; x < xa + len - 0.3; x += fsp) {
      if (rng() < 0.18) continue;
      const g = y0f(x, d) + H * f - 0.5;
      const c = jitter(C.fish, rng, 0.2);
      out(x, g, -dd, 0.1, 0.42, 0.06, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER);
    }
    if (out.due()) yield;
  }
}

// A reindeer, standing or grazing with its head down in the snow it has dug: dark body, pale neck
// and rump, thin legs, antlers. Drawn 1.7 times life size; MOVE.FLASH (brightens, never swells).
function reindeer(out, x, y, d, dir, rng) {
  const s = 1.7, mv = MOVE.FLASH, k = KIND.OTHER;
  const graze = rng() < 0.55;
  const c = jitter(C.deer, rng, 0.15), p = C.deerPale;
  const lr = Math.max(0.05, 0.0005 * d);
  // legs
  for (const [lx, lz] of [[0.45, 0.18], [0.45, -0.18], [-0.5, 0.18], [-0.5, -0.18]]) {
    strutM(out, x + dir * lx * s, y, -(d + lz * s), x + dir * lx * s, y + 0.8 * s, -(d + lz * s), lr * s * 0.8, mul3(c, 0.6), 2, mv, k);
  }
  // the barrel in two rows of small splats (three big ones were a grey fuzz the colour of the
  // snow): a dark back, a paler flank and belly line, the pale rump and the white bib of the neck
  for (let i = 0; i < 6; i++) {
    const t = (i + 0.5) / 6 - 0.5, bx = x + dir * t * 1.35 * s, hump = 0.05 * Math.cos(t * 3.1) * s;
    out(bx, y + 1.12 * s + hump, -d, 0.17 * s, 0.13 * s, 0.2 * s, c[0] * 0.8, c[1] * 0.8, c[2] * 0.8, 1, 0, 0, 0, 1, k, mv);
    out(bx, y + 0.9 * s, -(d - 0.06), 0.17 * s, 0.13 * s, 0.2 * s, lerp(c[0], p[0], 0.3), lerp(c[1], p[1], 0.3), lerp(c[2], p[2], 0.3), 1, 0, 0, 0, 1, k, mv);
  }
  out(x - dir * 0.7 * s, y + 1.0 * s, -(d - 0.05), 0.09 * s, 0.17 * s, 0.18 * s, p[0], p[1], p[2], 1, 0, 0, 0, 1, k, mv);
  out(x + dir * 0.62 * s, y + 0.92 * s, -(d - 0.1), 0.11 * s, 0.2 * s, 0.14 * s, p[0], p[1], p[2], 1, 0, 0, 0, 1, k, mv);
  // its shadow in the trodden snow
  out(x, y + 0.04, -(d - 0.1), 0.85 * s, 0.03, 0.3 * s, 0.3, 0.32, 0.38, 0.6, 0, 0, 0, 1, KIND.GROUND, MOVE.STILL);
  const hx = x + dir * (graze ? 1.05 : 0.95) * s, hy = y + (graze ? 0.35 : 1.55) * s;
  strutM(out, x + dir * 0.6 * s, y + 1.1 * s, -d, hx, hy, -d, 0.11 * s, mul3(p, 0.8), 3, mv, k);
  out(hx + dir * 0.1 * s, hy, -d, 0.2 * s, 0.11 * s, 0.1 * s, c[0], c[1], c[2], 1, 0, 0, 0, 1, k, mv);
  // antlers: two beams sweeping back and up with a tine each
  const ar = Math.max(0.035, 0.00045 * d) * s;
  for (const sg of [-1, 1]) {
    const bx = hx - dir * 0.1 * s, by = hy + 0.1 * s, bz = -(d + sg * 0.08 * s);
    const tx = bx - dir * 0.35 * s, ty = by + (graze ? 0.35 : 0.6) * s, tz = -(d + sg * 0.3 * s);
    strutM(out, bx, by, bz, tx, ty, tz, ar, C.antler, 2, mv, k);
    strutM(out, tx, ty, tz, tx + dir * 0.25 * s, ty + 0.3 * s, tz, ar * 0.8, C.antler, 1, mv, k);
  }
}

// A skier on a track across the snow with a headlamp: the figure FLASH, the lamp a light, and the
// headlamp's beam lying on the snow ahead.
function skier(out, x, y, d, dir, Ls) {
  const s = 1.6, mv = MOVE.FLASH, k = KIND.OTHER, lr = Math.max(0.05, 0.0005 * d) * s;
  strutM(out, x - 0.1 * s, y, -d, x + dir * 0.05 * s, y + 0.85 * s, -d, lr * 1.6, [0.08, 0.08, 0.1], 2, mv, k);
  strutM(out, x + 0.25 * s * dir, y, -(d + 0.15), x + dir * 0.1 * s, y + 0.85 * s, -(d + 0.15), lr * 1.6, [0.08, 0.08, 0.1], 2, mv, k);
  out(x + dir * 0.12 * s, y + 1.2 * s, -d, 0.2 * s, 0.36 * s, 0.17 * s, C.coat[0], C.coat[1], C.coat[2], 1, 0, 0, 0, 1, k, mv);
  out(x + dir * 0.2 * s, y + 1.67 * s, -d, 0.1 * s, 0.12 * s, 0.1 * s, 0.1, 0.09, 0.09, 1, 0, 0, 0, 1, k, mv);
  strutM(out, x + dir * 0.35 * s, y + 1.25 * s, -(d - 0.2), x - dir * 0.35 * s, y, -(d - 0.25), lr, [0.3, 0.3, 0.32], 2, mv, k);
  strutM(out, x - 0.7 * s, y + 0.03, -(d + 0.05), x + 1.0 * s, y + 0.03, -(d + 0.05), lr * 0.8, [0.2, 0.2, 0.22], 2, mv, k);
  if (!Ls.on) return;
  glow(out, x + dir * 0.27 * s, y + 1.72 * s, d - 0.1, WHITE, 0.07, 0.25);
  L(out, x + dir * 5, y + 0.06, d, 3.6, 0.04, 1.4, LIT_WHITE, 0.16);
}

// Trees at the shore. A spruce: a dark cone of drooping tiers, each carrying snow on top. A birch:
// a pale trunk and a dark spray of twigs. Each tree's splats in its one grove group.
function* spruce(ctx, out0, x, y, d, h, g, rng) {
  const out = tagOut(out0, grove(g));
  // a narrow spire of drooping tiers, each a ring of thin branch strokes sloping down and out with a
  // stroke of snow along its upper side; no two alike (width, tier spacing, gaps, a lean, a ragged
  // top). A slim dark core keeps the snow behind from showing through the gaps.
  const wr = 0.2 + 0.14 * rng(), w = h * wr;
  const tiers = clamp(Math.round(h / (0.8 + 0.4 * rng())), 4, 13);
  const lean = (rng() - 0.5) * 0.06 * h;
  const per0 = d < 80 ? 14 : d < 160 ? 10 : 7;
  strut(out, x, y - 0.3, -d, x + lean, y + h, -d, Math.max(0.07, h * 0.016, 0.0005 * d), [0.07, 0.06, 0.05], 3, 1, KIND.TREE);
  out(x + lean * 0.4, y + h * 0.4, -d, w * 0.32, h * 0.36, w * 0.32, C.spruce[0] * 0.6, C.spruce[1] * 0.6, C.spruce[2] * 0.6, 1, 0, 0, 0, 1, KIND.TREE);
  // the hollow the tree stands in: the snow in its lee lies in shadow (a tree with nothing under it
  // floats, and by night the shadow is half of what tells it from the slope)
  out0(x + w * 0.15, y + 0.05, -(d - w * 0.15), w * 0.6, 0.03, w * 0.3, 0.3, 0.32, 0.38, 0.6, 0, 0, 0, 1, KIND.GROUND, MOVE.STILL);
  const th = Math.max(0.045, 0.0006 * d);
  for (let t = 0; t < tiers; t++) {
    const f = (t + 0.3 + 0.4 * rng()) / tiers, ty = y + h * (0.08 + 0.9 * f), cx0 = x + lean * f;
    const tw = (w * Math.pow(1 - f, 1.1) + 0.18) * (0.8 + 0.4 * rng());
    const droop = 0.45 + 0.25 * rng();
    // the tier's dark underside: a skirt under the boughs, so each tier is a band of snow over a
    // band of black and the spire reads as tiers from far off (snow on every bough alone was grey fuzz)
    out(cx0, ty - tw * droop * 0.4, -(d - 0.05), tw * 0.42, clamp(tw * droop * 0.26, 0.08, 0.2), tw * 0.35, C.spruce[0] * 0.5, C.spruce[1] * 0.5, C.spruce[2] * 0.5, 1, 0, 0, 0, 1, KIND.TREE);
    const top = smooth(0.35, 0.95, f), per = tw > 1.1 ? Math.round(per0 * 1.5) : per0;
    for (let k = 0; k < per; k++) {
      if (rng() < 0.15) continue;                                  // a gap in the tier
      const a = ((k + rng() * 0.7) / per) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      if (sa < -0.55) continue;                                    // the back, hidden by the core
      const dx = ca, dy = -droop, dz = sa, l = Math.hypot(dx, dy, dz);
      const Lb = tw * (0.75 + 0.45 * rng());
      const q = quatXTo(dx / l, dy / l, dz / l);
      const cx = cx0 + dx / l * Lb * 0.5, cy = ty + dy / l * Lb * 0.5, cz = -(d - dz / l * Lb * 0.5);
      const c = jitter(C.spruce, rng, 0.25);
      const bt = Math.max(th, Math.min(Lb * 0.13, 0.12));
      out(cx, cy, cz, Lb * 0.5, bt, bt * 1.6, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], KIND.TREE);
      if (rng() < 0.45 + 0.4 * top && sa > -0.25) {
        // snow lying along the bough's inner two thirds (the tip hangs clear and dark), brighter
        // and greener up the tree where it faces the sky and the aurora
        const sc = mul3(mix3(C.spruceSnow, C.snowGreen, 0.55 * top), 0.9 + 0.25 * rng() + 0.12 * top);
        out(cx - dx / l * Lb * 0.16, cy + bt * 1.2, cz, Lb * 0.3, bt * 0.7, bt * 1.4, Math.min(0.8, sc[0]), Math.min(0.8, sc[1]), Math.min(0.8, sc[2]), 1, q[0], q[1], q[2], q[3], KIND.TREE);
      }
    }
  }
  // the leader: a thin dark spike above the top tier
  strut(out, x + lean, y + h * 0.95, -d, x + lean * 1.05, y + h * 1.07, -d, Math.max(0.04, 0.0004 * d), C.spruce, 2, 1, KIND.TREE);
  if (out.due()) yield;
}
function* birch(ctx, out0, x, y, d, h, g, rng) {
  const out = tagOut(out0, grove(g));
  // bare in winter: a pale trunk, branches climbing out of it, twigs off them, and a thin haze of
  // fine twigs round the crown
  const tr = Math.max(0.09, h * 0.018, 0.0005 * d);
  const lean = (rng() - 0.5) * 0.6;
  strut(out, x, y - 0.2, -d, x + lean, y + h * 0.85, -d, tr, C.birch, 4, 1, KIND.TREE);
  const tw = Math.max(0.03, tr * 0.4), nb = 5 + Math.floor(rng() * 4);
  for (let i = 0; i < nb; i++) {
    const f = 0.35 + 0.5 * (i + rng()) / nb, bx = x + lean * f / 0.85, by = y + h * f;
    const a = rng() * Math.PI * 2, up = 0.7 + 0.8 * rng(), len = h * (0.16 + 0.18 * rng()) * (1.1 - 0.5 * f);
    const ex = bx + Math.cos(a) * len, ey = by + up * len * 0.8, ez = d + Math.sin(a) * len * 0.6;
    strut(out, bx, by, -d, ex, ey, -ez, tw * 1.4, C.birch, 2, 1, KIND.TREE);
    for (let k = 0; k < 3; k++) {
      const t = 0.4 + 0.5 * rng(), sx = bx + (ex - bx) * t, sy = by + (ey - by) * t, sz = d + (ez - d) * t;
      const a2 = a + (rng() - 0.5) * 1.6, l2 = len * (0.3 + 0.3 * rng());
      strut(out, sx, sy, -sz, sx + Math.cos(a2) * l2, sy + l2 * (0.4 + 0.6 * rng()), -(sz + Math.sin(a2) * l2 * 0.6), tw, C.twig, 1, 1, KIND.TREE);
    }
  }
  const n = Math.round(clamp(18 * out0.density, 6, 26));
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, rr = Math.sqrt(rng()) * h * 0.22;
    const c = jitter(C.twig, rng, 0.2);
    out(x + lean * 0.8 + Math.cos(a) * rr, y + h * (0.6 + 0.4 * rng()), -(d + Math.sin(a) * rr * 0.7), 0.22 + 0.15 * rng(), 0.2 + 0.15 * rng(), 0.2, c[0], c[1], c[2], 0.35, 0, 0, 0, 1, KIND.TREE);
  }
  if (out.due()) yield;
}

// A white wooden church: a nave with a steep roof, a west tower with its spire, tall lit windows,
// and the walls in a floodlight (laid thin as light over the white boards).
function* church(ctx, out, x, d, y, rng, Ls) {
  const s = faceS(out, d);
  yield* cabin(ctx, out, x + 3, d, { w: 14, dep: 8, h: 6, rh: 4.6, base: y, wall: C.whiteWood, rng, on: false, chimney: false, grd: () => y });
  // the tower
  const tx = x - 6.4, tw = 4.4, th = 13, td = d - 0.5;
  yield* quad(out, tx - tw / 2, y, -(td - tw / 2), 1, 0, 0, 0, 1, 0, tw, th, s, (a, b) => (Math.abs(a - 0.5) < 0.14 && b > 0.7 && b < 0.86 ? [0.05, 0.05, 0.06] : mul3(C.whiteWood, 0.8)));
  yield* quad(out, tx - tw / 2, y, -(td + tw / 2), 0, 0, 1, 0, 1, 0, tw, th, s, () => mul3(C.whiteWood, 0.95));
  yield* quad(out, tx + tw / 2, y, -(td + tw / 2), 0, 0, 1, 0, 1, 0, tw, th, s, () => mul3(C.whiteWood, 0.55));
  // the spire: rings of dark shingle round the camera side of a cone
  const sh = 9, rows = Math.max(3, Math.round(sh / (s * 1.4)));
  for (let r = 0; r < rows; r++) {
    const f = (r + 0.5) / rows, R = (tw / 2) * 0.95 * (1 - f), yy = y + th + f * sh;
    const m = Math.max(3, Math.round((Math.PI * R) / (s * 1.3)));
    for (let k = 0; k < m; k++) {
      const a = ((k + 0.5) / m - 0.5) * Math.PI * 1.3;
      out(tx + Math.sin(a) * R, yy, -(td - Math.cos(a) * R), Math.max(0.08, (Math.PI * R * 1.3 / m) * 0.62), (sh / rows) * 0.62, 0.05, 0.16, 0.15, 0.16, 1, 0, Math.sin(a / 2), 0, Math.cos(a / 2), KIND.BUILDING);
    }
  }
  if (out.due()) yield;
  if (!Ls.on) return;
  for (let i = 0; i < 4; i++) {
    const wx = x - 2 + i * 3.2;
    for (const yy of [y + 2.4, y + 3.6]) L(out, wx, yy, d - 4.06, 0.22, 0.42, 0.03, WIN2, 1);
  }
  // the floodlight on the front of the nave and the tower, and its lamps in the snow
  for (let i = 0; i < 7; i++) L(out, x - 4 + i * 2.3 + 3, y + 3, d - 4.04, 1.6, 2.6, 0.05, LIT_WHITE, 0.16);
  for (let j = 0; j < 4; j++) L(out, tx, y + 2 + j * 3, td - tw / 2 - 0.04, 1.7, 1.8, 0.05, LIT_WHITE, 0.2);
  for (const fx of [x - 3, x + 9]) glow(out, fx, y + 0.3, d - 8, WHITE, 0.08, 0.25);
  pool(out, x + 3, y, d - 7, 7, LIT_WHITE, 0.09);
  glow(out, tx, y + th + sh + 0.6, td, RED, 0.12, 0.15);
}

// ---------------------------------------------------------------------------------------------
// The near side: the slope from the line down to the water, and what stands on it
// ---------------------------------------------------------------------------------------------
const inChunk = (ctx, x, m) => x > -m && x < ctx.length + m;
// For scripts (a census of what stands where): counts a thing of `kind` whose anchor is x (chunk
// local) when a script has put a tally on the ctx. Free otherwise.
const census = (ctx, kind, x) => { if (ctx.census && x >= 0 && x < ctx.length) ctx.census[kind] = (ctx.census[kind] || 0) + 1; };
// A cabin's lit-wall colour by its paint.
const litFor = (wall) => (wall === C.ochre ? LIT_OCHRE : wall === C.whiteWood ? LIT_WHITE : LIT_RED);
// A harbour: the quay with its lamps, fishing boats along it, rorbuer on stilts either side.
function* harbourPiece(ctx, out, W, H, Ls, dz) {
  const rng = makeRng(H.seed);
  const xa = H.cx - H.half, xb = H.cx + H.half, dq = H.dq, x0 = ctx.x0;
  const m = mirrorOut(out);
  const grd = (x, d) => groundAt(W, x + x0, d);
  // layout first (so nothing placed depends on the budget)
  const boats = [];
  for (let k = 0; k < H.boats; k++) boats.push({ x: xa + (k + 0.3 + 0.4 * rng()) * (xb - xa) / H.boats, len: 11 + 5 * rng(), dir: rng() < 0.5 ? 1 : -1, seed: Math.floor(rng() * 1e9) });
  const cabins = [];
  for (let k = 0; k < H.cabins; k++) {
    const side = k % 2 ? 1 : -1, wx = (side > 0 ? xb + 14 : xa - 14) + side * Math.floor(k / 2) * (13 + 5 * rng());
    cabins.push({ wx, w: 7 + 3 * rng(), dep: 6 + rng(), h: 4.2 + 1.4 * rng(), wall: rng() < 0.7 ? C.red : C.ochre, g: Math.floor(rng() * 8), seed: Math.floor(rng() * 1e9), tall: rng() });
  }
  const sheds = [];
  const nSh = 1 + (rng() < 0.5 ? 1 : 0);
  for (let k = 0; k < nSh; k++) sheds.push({ x: xa + (k + 0.25 + 0.5 * rng()) * (xb - xa) / nSh, w: 13 + 7 * rng(), wall: [C.red, C.ochre, C.whiteWood, C.red][Math.floor(rng() * 4)], g: Math.floor(rng() * 8), seed: Math.floor(rng() * 1e9) });
  const s = faceS(out, dq);
  // the quay's sheds: big timber warehouses on the made ground, a chorus group each
  for (const sh of sheds) {
    if (!inChunk(ctx, sh.x - x0, sh.w)) continue;
    yield* cabin(ctx, tagOut(out, chorus(sh.g)), sh.x - x0, dq - 15, { w: sh.w, dep: 10, h: 6.2, rh: 4, base: QUAY_Y - 0.2, wall: sh.wall, lit: litFor(sh.wall), rng: makeRng(sh.seed), on: Ls.on, grd: () => QUAY_Y, litShare: 0.45, door: -0.15 });
  }
  // the quay's face to the water: timber piles and planking over a dark stone foot
  if (inChunk(ctx, xa - x0, 0) || inChunk(ctx, xb - x0, 0) || (xa < x0 && xb > x0 + ctx.length)) {
    yield* quad(m, xa - x0, LV - 0.4, -dq, 1, 0, 0, 0, 1, 0, xb - xa, QUAY_Y - LV + 0.4, s, (a, b) => {
      const pile = (a * (xb - xa) / 2.4) % 1 < 0.3;
      return b > 0.8 ? [0.22, 0.17, 0.12] : pile ? C.timber : mul3(C.quay, 0.7);
    }, KIND.BUILDING);
    // a strip of shore ice along the foot
    for (let x = xa; x < xb; x += 1.6) out(x - x0, LV + 0.05, -(dq + 1.2), 1.1, 0.04, 0.9, C.iceShelf[0], C.iceShelf[1], C.iceShelf[2], 1, 0, 0, 0, 1, KIND.GROUND);
    if (out.due()) yield;
  }
  // the quay's lamps (a row along the line: they chase)
  if (Ls.on) {
    for (let wx = xa + 6; wx <= xb - 4; wx += 16) {
      const x = wx - x0;
      if (!inChunk(ctx, x, 3)) continue;
      strut(m, x, QUAY_Y, -(dq - 2.4), x, QUAY_Y + 5.2, -(dq - 2.4), 0.08, C.steel, 3, 1);
      glow(m, x, QUAY_Y + 5.3, dq - 2.4, SODIUM, 0.13, 0.2, MOVE.CHASE);
      pool(out, x, QUAY_Y, dq - 4, 5, LIT_SNOW, 0.14, MOVE.CHASE);
      // ripples catching it below the quay
      for (let k = 0; k < 4; k++) L(out, x + (k - 1.5) * 1.6, LV + 0.03, dq + 3 + k * 2.5, 0.9 + k * 0.4, 0.02, 0.12, SODIUM, 0.35, MOVE.CHASE);
    }
  }
  for (const b of boats) {
    if (!inChunk(ctx, b.x - x0, 12)) continue;
    yield* fishingBoat(ctx, m, b.x - x0, dq + 9 + b.len * 0.15, b.len, b.dir, makeRng(b.seed), Ls);
  }
  for (const c of cabins) {
    if (!inChunk(ctx, c.wx - x0, 12)) continue;
    census(ctx, 'rorbu (harbour)', c.wx - x0);
    yield* rorbu(ctx, out, W, c.wx, c, Ls, dz);
  }
}
// A rorbu: a fisherman's cabin on posts at the shore, its front half out over the water. A chorus
// group by its place (its windows are lights, which never hop; a chorus lifts the whole cabin).
function* rorbu(ctx, out, W, wx, c, Ls, dz) {
  const S = shoreAt(W, wx, {});
  const d = S.dn + 1.5 - c.dep * 0.1, rng = makeRng(c.seed);
  const base = LV + 2.4;
  const m = tagOut(mirrorOut(out), chorus(c.g));
  const grd = (x, dd) => groundAt(W, x + ctx.x0, dd);
  // scale: cabins stacked into towers, each storey a whole cabin with its own lights
  const stack = dz && dz.scale > 0.2 && c.tall < 0.55 * dz.scale ? 2 + Math.floor(c.tall * 10) % 4 : 1;
  for (let k = 0; k < stack; k++) {
    const o = k ? tagOut(out, chorus(c.g)) : m;
    const kind = k ? KIND.SURREAL : KIND.BUILDING;
    const bb = base + k * (c.h + c.dep * 0.42 + 0.3);
    yield* cabin(ctx, o, wx - ctx.x0 + (k % 2) * 0.6, d, { w: c.w, dep: c.dep, h: c.h, base: bb, wall: c.wall, lit: litFor(c.wall), rng, on: Ls.on, stilts: k === 0, grd, kind, chimney: k === stack - 1 });
  }
}
// A cabin or a small house up on the slope (not on posts), its own chorus group.
function* slopeHouse(ctx, out, W, wx, d, rng, Ls) {
  const w = 7 + 4 * rng(), dep = 6 + 1.5 * rng(), h = 3.8 + 2.2 * rng();
  const wall = [C.red, C.red, C.ochre, C.whiteWood][Math.floor(rng() * 4)];
  let base = Infinity;
  for (const [a, b] of [[-w / 2, -dep / 2], [w / 2, -dep / 2], [-w / 2, dep / 2], [w / 2, dep / 2]]) base = Math.min(base, groundAt(W, wx + a, d + b));
  const g = Math.floor(rng() * 8);
  yield* cabin(ctx, tagOut(out, chorus(g)), wx - ctx.x0, d, { w, dep, h, base: base - 0.3, wall, lit: litFor(wall), rng, on: Ls.on, grd: (x, dd) => groundAt(W, x + ctx.x0, dd) });
}

const GCELL = 400, NBCELL = 420, RCELL = 150, KCELL = 260, DCELL = 1000, SKCELL = 1500, TCELL = 90, QCELL = 110, CCELL = 2900;
// How wooded the near slope is at world x: 0 open snow with a clump here and there, 1 a wood.
function woodAt(W, wx) { return smooth(0.6, 0.72, noise1(wx / 650, W.ws + 345)); }
// Wind-drifted snow: long low drifts lying along the shore, lit on their backs and blue-grey in
// their lee, and broad swells; a multiplier for the snow's tone (0.7 to 1). Without it a wide
// snowfield was half the window in one flat tone.
function driftTone(W, wx, d) {
  const a = noise2(wx / 46, d / 6.5, W.ws + 31), b = noise2(wx / 170, d / 34, W.ws + 32);
  return 0.7 + 0.22 * smooth(0.3, 0.62, a) + 0.08 * b;
}
function* nearPieces(ctx, out, W, Ls) {
  const x0 = ctx.x0, dz = ctx.dials || {};
  const S = {};
  // harbours
  for (const { i } of cellsAround(ctx, HCELL, 500)) {
    const H = harbour(W, i);
    if (H) census(ctx, 'harbour', H.cx - x0);
    if (H && inChunk(ctx, H.cx - x0, H.half + 260)) yield* harbourPiece(ctx, out, W, H, Ls, dz);
  }
  // cabins along the shore and up the slope
  for (const { i } of cellsAround(ctx, RCELL, 20)) {
    const r = worldRng(ctx, 310, i);
    if (r() > 0.6) continue;
    const wx = (i + 0.2 + 0.6 * r()) * RCELL;
    if (!inChunk(ctx, wx - x0, 12)) continue;
    shoreAt(W, wx, S);
    if (S.hw > 0.15) continue;
    const c = { w: 7 + 3 * r(), dep: 6 + r(), h: 4 + 1.5 * r(), wall: r() < 0.65 ? C.red : C.ochre, g: Math.floor(r() * 8), seed: Math.floor(r() * 1e9), tall: r() };
    if (r() < 0.6) { census(ctx, 'rorbu', wx - x0); yield* rorbu(ctx, out, W, wx, c, Ls, dz); }
    else {
      const d = landD(S, r(), 12, 42, 22);
      if (d > 0) census(ctx, 'slope house', wx - x0);
      if (d > 0) yield* slopeHouse(ctx, out, W, wx, d, r, Ls);
    }
  }
  // a boathouse (naust) at the water every 400 m or so, its door lamp lit, so the shore is never
  // dark for long; moved clear of any cabin of the cells above
  for (const { i } of cellsAround(ctx, GCELL, 20)) {
    const r = worldRng(ctx, 315, i);
    let wx = (i + 0.15 + 0.7 * r()) * GCELL;
    for (let j = Math.floor(wx / RCELL) - 1; j <= Math.floor(wx / RCELL) + 1; j++) {
      const r2 = worldRng(ctx, 310, j);
      if (r2() > 0.6) continue;
      const cx = (j + 0.2 + 0.6 * r2()) * RCELL;
      if (Math.abs(cx - wx) < 18) wx = cx + (wx >= cx ? 18 : -18);
    }
    if (!inChunk(ctx, wx - x0, 10)) continue;
    shoreAt(W, wx, S);
    if (S.hw > 0.15) continue;
    const c = { w: 5 + 2 * r(), dep: 5 + r(), h: 3.2 + 0.6 * r(), wall: r() < 0.7 ? C.red : r() < 0.5 ? C.ochre : C.whiteWood, g: Math.floor(r() * 8), seed: Math.floor(r() * 1e9), tall: 1 };
    census(ctx, 'boathouse', wx - x0);
    yield* rorbu(ctx, out, W, wx, c, Ls, null);
  }
  // the church, where the slope is wide
  for (const { i } of cellsAround(ctx, CCELL, 30)) {
    const r = worldRng(ctx, 320, i);
    if (r() > 0.6) continue;
    const wx = (i + 0.3 + 0.4 * r()) * CCELL;
    if (!inChunk(ctx, wx - x0, 20)) continue;
    shoreAt(W, wx, S);
    const d = landD(S, r(), 18, 46, 22);
    if (d < 0 || S.hw > 0.3) continue;
    let y = Infinity;
    for (const a of [-11, 0, 11]) for (const b of [-4, 4]) y = Math.min(y, groundAt(W, wx + a, d + b));
    census(ctx, 'church', wx - x0);
    yield* church(ctx, tagOut(out, chorus(Math.floor(r() * 8))), wx - x0, d, y - 0.3, r, Ls);
  }
  // drying racks on the snow between the road and the shore
  for (const { i } of cellsAround(ctx, KCELL, 40)) {
    const r = worldRng(ctx, 330, i);
    if (r() > 0.42) continue;
    const wx = (i + 0.1 + 0.5 * r()) * KCELL, len = 16 + 22 * r();
    if (!inChunk(ctx, wx - x0, len + 2) && !inChunk(ctx, wx + len - x0, 2)) continue;
    shoreAt(W, wx, S);
    const d = landD(S, r(), 9, 38, 14), fish = r() < 0.55;
    if (d < 0) continue;
    census(ctx, 'drying rack', wx - x0);
    yield* rack(ctx, out, wx - x0, len, d, (x, dd) => groundAt(W, x + x0, dd), fish, r);
    const d2 = d + 6 + 4 * r();
    if (r() < 0.5 && landClamp(S, d2, d < roadD(S) ? -1 : 1, 9, 38, 14) === d2) yield* rack(ctx, out, wx - x0 + 3 + 8 * r(), len * 0.8, d2, (x, dd) => groundAt(W, x + x0, dd), r() < 0.5, r);
  }
  // trees: spruce and birch in clumps of two to nine round a centre, sizes from saplings to tall
  // trees, each kind on a pair of grove groups two apart (neighbours of a kind alternate)
  // WOODS: in stretches of the line (woodAt, about one kilometre in three) the slope is wooded:
  // every cell has its clump and two more beside it, each larger and wider, so the line runs
  // through snow-laden spruce and birch with the fjord seen between the trunks.
  for (const { i } of cellsAround(ctx, TCELL, 30)) for (let m = 0; m < 3; m++) {
    const r = m ? worldRng(ctx, 346 + m, i) : worldRng(ctx, 340, i);
    const wood = woodAt(W, (i + 0.5) * TCELL);
    if (m === 2 && (out.density || 1) < 0.75) continue;      // (a low budget keeps two clumps of the three)
    if (m ? r() > wood : r() > 0.42 + 0.58 * wood) continue;
    const cx = (i + 0.2 + 0.6 * r()) * TCELL, n = 2 + Math.floor(r() * r() * 8) + Math.round(4 * wood), spread = Math.min(27, (4 + 9 * r()) * (1 + wood));
    const spMix = r() < 0.7 ? 0.85 : 0.35;                          // a spruce clump, or a birch clump
    const u0 = r();
    for (let k = 0; k < n; k++) {
      const wx = cx + (r() - 0.5) * 2 * spread, du = (r() - 0.5) * spread * 1.4;
      const sp = r() < spMix, big = r(), salt = r();
      if (!inChunk(ctx, wx - x0, 4)) continue;
      shoreAt(W, wx, S);
      const d0 = landD(S, u0, 6, 34, 4);
      if (d0 < 0 || S.hw > 0.5) continue;
      const d = landClamp(S, d0 + du, d0 < roadD(S) ? -1 : 1, 6, 34, 4), y = groundAt(W, wx, d);
      const h = sp ? 3.5 + 11 * Math.pow(big, 1.5) + 2.5 * salt + 2 * woodAt(W, wx) : 5 + 6 * big;
      const odd = (Math.floor(wx / 7) + Math.floor(d / 7)) & 1;
      census(ctx, sp ? 'spruce' : 'birch', wx - x0);
      if (sp) yield* spruce(ctx, out, wx - x0, y, d, h, 1 + 2 * odd, makeRng(hashInts(W.ws, 341, i, k + 32 * m)));
      else yield* birch(ctx, out, wx - x0, y, d, h, 2 * odd, makeRng(hashInts(W.ws, 342, i, k + 32 * m)));
    }
  }
  // reindeer, grazing on the open snow
  for (const { i } of cellsAround(ctx, DCELL, 40)) {
    const r = worldRng(ctx, 350, i);
    if (r() > 0.45) continue;
    const cx = (i + 0.2 + 0.6 * r()) * DCELL;
    if (!inChunk(ctx, cx - x0, 45)) continue;
    shoreAt(W, cx, S);
    const dc = landD(S, r(), 12, 42, 12), n = 4 + Math.floor(r() * 8);
    if (dc < 0 || S.hw > 0.2) continue;
    const side = dc < roadD(S) ? -1 : 1;
    for (let k = 0; k < n; k++) {
      const x = cx + (r() - 0.5) * 36, d = landClamp(shoreAt(W, x, {}), dc + (r() - 0.5) * 18, side, 8, 38, 6);
      census(ctx, 'reindeer', x - x0);
      reindeer(out, x - x0, groundAt(W, x, d), d, r() < 0.5 ? 1 : -1, r);
    }
    if (out.due()) yield;
  }
  // a skier on a track across the snowfield, headlamp lit
  for (const { i } of cellsAround(ctx, SKCELL, 250)) {
    const r = worldRng(ctx, 360, i);
    if (r() > 0.5) continue;
    const cx = (i + 0.3 + 0.4 * r()) * SKCELL, dir = r() < 0.5 ? 1 : -1;
    shoreAt(W, cx, S);
    const ds = landD(S, 0.25 + 0.5 * r(), 12, 42, 12);
    if (ds < 0) continue;
    const side = ds < roadD(S) ? -1 : 1;
    // the track: two grooves along x for 400 m (each piece keeps its own distance from the line)
    const step = 0.9 / Math.min(1, Math.sqrt(out.density));
    for (let wx = Math.max(cx - 200, x0); wx < Math.min(cx + 200, x0 + ctx.length); wx += step) {
      const sh = shoreAt(W, wx, S), dd = landClamp(sh, ds + 6 * (noise1(wx / 90, W.ws + 361) - 0.5), side, 6, 36, 5);
      for (const o of [-0.35, 0.35]) out(wx - x0, groundAt(W, wx, dd + o) + 0.02, -(dd + o), step * 0.7, 0.03, 0.09, 0.44, 0.47, 0.52, 1, 0, 0, 0, 1, KIND.GROUND);
      if (out.due()) yield;
    }
    if (inChunk(ctx, cx - x0, 4)) {
      const sh = shoreAt(W, cx, S), dd = landClamp(sh, ds + 6 * (noise1(cx / 90, W.ws + 361) - 0.5), side, 6, 36, 5);
      census(ctx, 'skier', cx - x0);
      skier(out, cx - x0, groundAt(W, cx, dd), dd - 0.5, dir, Ls);
    }
  }
  // fishing boats lying at anchor off the shore, lit, their lights streaking down the water
  for (const { i } of cellsAround(ctx, NBCELL, 20)) {
    const r = worldRng(ctx, 375, i);
    if (r() > 0.6) continue;
    const wx = (i + 0.2 + 0.6 * r()) * NBCELL, len = 9 + 6 * r();
    if (!inChunk(ctx, wx - x0, len)) continue;
    shoreAt(W, wx, S);
    if (S.hw > 0.3) continue;
    const d = S.dn + 30 + r() * Math.max(0, 260 - S.dn - 30);
    if (d > 285 || d < S.dn + 25) continue;
    census(ctx, 'boat at anchor (near)', wx - x0);
    yield* fishingBoat(ctx, mirrorOut(out), wx - x0, d, len, r() < 0.5 ? 1 : -1, r, Ls);
  }
  // skerries in the water near the shore, snow on their tops
  for (const { i } of cellsAround(ctx, QCELL, 10)) {
    const r = worldRng(ctx, 370, i);
    if (r() > 0.45) continue;
    const wx = (i + r()) * QCELL;
    shoreAt(W, wx, S);
    const d = S.dn + 18 + r() * (270 - S.dn - 18), rx = 2 + 5 * r();
    if (d > 280 || d < S.dn + 14 || !inChunk(ctx, wx - x0, rx)) continue;
    census(ctx, 'skerry (near)', wx - x0);
    facetRock(mirrorOut(out), wx - x0, LV - 0.2, d, rx, rx * (0.25 + 0.3 * r()), rx * 0.6, { color: C.rock, rng: r, moss: 1, mossColor: C.snow, cracks: 0, seat: false, n: 260 });
    if (out.due()) yield;
  }
}
// Boulders under snow caps and willow scrub poking out of the snow on the slope.
function* slopeBits(ctx, out, W, Sx) {
  const x0 = ctx.x0;
  for (const { i } of cellsAround(ctx, 17, 3)) {
    const r = worldRng(ctx, 380, i);
    if (r() > 0.3) continue;
    const wx = (i + r()) * 17, x = wx - x0, u = r(), rx = 0.8 + 1.8 * r();
    if (!inChunk(ctx, x, rx)) continue;
    const S = Sx(x), dr = roadD(S), d = 30 + (S.dn - 33) * u;
    if (Math.abs(d - dr) < 7 || (S.hw > 0.5 && d > S.dq - 36)) continue;
    facetRock(out, x, groundAt(W, wx, d, S) - 0.15, d, rx, rx * 0.55, rx * 0.7, { color: C.rock, rng: r, moss: 1, mossColor: C.snow, cracks: 0, n: 120 });
    if (out.due()) yield;
  }
  for (const { i } of cellsAround(ctx, 11, 2)) {
    const r = worldRng(ctx, 390, i);
    if (r() > 0.28) continue;
    const wx = (i + r()) * 11, x = wx - x0, u = r();
    if (!inChunk(ctx, x, 1)) continue;
    const S = Sx(x), dr = roadD(S), d = 30 + (S.dn - 33) * u;
    if (Math.abs(d - dr) < 6 || (S.hw > 0.5 && d > S.dq - 36)) continue;
    const y = groundAt(W, wx, d, S), n = 5 + Math.floor(r() * 6), rr = Math.max(0.03, 0.00045 * d);
    for (let k = 0; k < n; k++) {
      const a = (r() - 0.5) * 1.4, h = 0.9 + 1.4 * r();
      strut(out, x + (r() - 0.5) * 0.8, y - 0.1, -(d + (r() - 0.5) * 0.8), x + Math.sin(a) * h * 0.5, y + h, -(d + (r() - 0.5) * 0.6), rr, [0.13, 0.09, 0.08], 2, 1, KIND.OTHER);
    }
    if (out.due()) yield;
  }
}
// The road: snow poles, lamps near the harbours, and the traffic (kit MOVE.TRAFFIC: a continuous
// line of light splats along each lane, lit by the shader only under a vehicle's lamps).
function* road(ctx, out, W, Ls, Sx) {
  const x0 = ctx.x0, S = {};
  // snow poles on the water side, every 40 m
  for (const { i, x } of cellsAround(ctx, 40, 0)) {
    if (x < 0 || x >= ctx.length) continue;
    const sh = Sx(x), dr = roadD(sh) + 4.4, y = groundAt(W, x + x0, dr, sh);
    strut(out, x, y - 0.2, -dr, x, y + 1.7, -dr, 0.05, [0.12, 0.1, 0.09], 2, 1);
    strut(out, x, y + 1.7, -dr, x, y + 2.2, -dr, 0.055, [0.6, 0.22, 0.06], 1, 1);
    if (out.due()) yield;
  }
  if (!Ls.on) return;
  // road lamps through the harbours' villages (CHASE), on the line side, pools on the road
  for (const { i } of cellsAround(ctx, HCELL, 500)) {
    const H = harbour(W, i);
    if (!H) continue;
    for (let wx = Math.ceil((H.cx - H.half - 180) / 34) * 34; wx <= H.cx + H.half + 180; wx += 34) {
      const x = wx - x0;
      if (x < 0 || x >= ctx.length) continue;
      const sh = shoreAt(W, wx, S), dr = roadD(sh), dl = dr - 4.6, y = groundAt(W, wx, dl);
      strut(out, x, y - 0.2, -dl, x, y + 7, -dl, 0.08, C.steel, 3, 1);
      strut(out, x, y + 7, -dl, x, y + 7.2, -(dl + 1.6), 0.06, C.steel, 1, 1);
      glow(out, x, y + 7, dl + 1.6, LAMP, 0.12, 0.2, MOVE.CHASE);
      pool(out, x, groundAt(W, wx, dr), dr, 5.5, LIT_SNOW, 0.16, MOVE.CHASE);
      if (out.due()) yield;
    }
  }
  // a car now and then (one to a 650 m cell, half the cells): a rider (kit rideCell, MOVE.RIDE),
  // carried along the road at a sixth of the train's speed the way its 24 m cell runs, lamps lit and
  // its beam on the snow ahead. Only where the road runs straight for 25 m either side, since the
  // carry slides it that far along the line at the edges of the view.
  for (const { i } of cellsAround(ctx, CARCELL, 30)) {
    const r = worldRng(ctx, 395, i);
    if (r() > 0.5) continue;
    const c0 = rideCell((i + 0.2 + 0.6 * r()) * CARCELL), wx = c0.wx + (r() - 0.5) * 8, dir = c0.dir;
    if (!inChunk(ctx, wx - x0, 4)) continue;
    const S1 = shoreAt(W, wx, {}), dr = roadD(S1);
    if (Math.abs(roadD(shoreAt(W, wx - 25, {})) - dr) > 1.5 || Math.abs(roadD(shoreAt(W, wx + 25, {})) - dr) > 1.5) continue;
    census(ctx, 'car', wx - x0);
    yield* car(ctx, out, wx - x0, dr + (dir > 0 ? 1.6 : -1.6), groundAt(W, wx, dr, S1), dir, r, Ls);
  }
}
const CARCELL = 650;
function* car(ctx, out, x, d, y, dir, rng, Ls) {
  const mv = MOVE.RIDE, k = KIND.OTHER, Lc = 4.3, s = Math.max(0.1, detail(out, d, 1.1) * 0.7);
  const paint = [[0.5, 0.06, 0.05], [0.12, 0.14, 0.18], [0.55, 0.56, 0.58], [0.06, 0.12, 0.22], [0.3, 0.32, 0.3]][Math.floor(rng() * 5)];
  // the body: a low box, the cabin above it set back, glass dark, wheels; seen from the side
  for (let a = -Lc / 2 + s / 2; a < Lc / 2; a += s * 0.8) {
    for (let h = 0.3; h < 0.95; h += s * 0.8) out(x + a, y + h, -(d - 0.85), s * 0.6, s * 0.55, 0.05, paint[0], paint[1], paint[2], 1, 0, 0, 0, 1, k, mv);
    out(x + a, y + 0.96, -(d - 0.1), s * 0.6, 0.06, 0.8, mul3(C.snow, 0.9)[0], mul3(C.snow, 0.9)[1], mul3(C.snow, 0.9)[2], 1, 0, 0, 0, 1, k, mv);
  }
  for (let a = -0.9; a < 1.0; a += s * 0.8) {
    const front = dir * a > 0.5;
    const c = front ? [0.05, 0.06, 0.08] : [0.07, 0.08, 0.1];
    out(x + a - dir * 0.2, y + 1.22, -(d - 0.75), s * 0.6, 0.27, 0.05, c[0], c[1], c[2], 1, 0, 0, 0, 1, k, mv);
  }
  out(x - dir * 0.2, y + 1.46, -(d - 0.1), 1.0, 0.06, 0.75, C.snow[0], C.snow[1], C.snow[2], 1, 0, 0, 0, 1, k, mv);
  for (const a of [-1.3, 1.3]) out(x + a, y + 0.3, -(d - 0.86), 0.33, 0.33, 0.06, 0.03, 0.03, 0.03, 1, 0, 0, 0, 1, k, mv);
  if (!Ls.on) return;
  // the lamps: two headlamps and their beam ahead on the road, two red tail lamps
  const fx = x + dir * Lc / 2, bx = x - dir * Lc / 2, lr = Math.max(0.1, 0.0009 * d);
  for (const o of [-0.65, 0.65]) {
    glow(out, fx, y + 0.65, d + o, HEAD, lr, 0.22, mv);
    glow(out, bx, y + 0.75, d + o, TAIL, lr * 0.8, 0.18, mv);
  }
  L(out, fx + dir * 9, y + 0.06, d, 8, 0.05, 1.6, LIT_SNOW, 0.28, mv);
  L(out, fx + dir * 3.5, y + 0.06, d, 3.2, 0.05, 1.3, LIT_SNOW, 0.3, mv);
  if (out.due()) yield;
}

// ---------------------------------------------------------------------------------------------
// The fills: snow, the shore, the shore ice and the water's veil
// ---------------------------------------------------------------------------------------------
// The water's veil: what the eye sees of the water itself, the rest being the mirror under it. Its
// opacity follows Fresnel's law for the angle the eye looks down at it, bent toward the mirror.
function veilO(d, cover = 1) {
  const sd = EYE_W / Math.hypot(EYE_W, d);
  const R = 0.02 + 0.98 * Math.pow(1 - sd, 5);
  const o = clamp(0.6 * (1 - R), 0.05, 0.34);
  // the splats overlap `cover` deep: each carries the share that makes the whole come to o
  return 1 - Math.pow(1 - o, 1 / Math.max(1, cover));
}
function* nearFill(ctx, out, W, Sx, dn0, df0, n, p = 1.5, cover = 2.8) {
  const rng = ctx.rng, Lx = ctx.length, ws = W.ws;
  if (n <= 0) return;
  const a1 = 1 - p, A = Math.pow(dn0, a1), B = Math.pow(df0, a1), Z = (B - A) / a1;
  for (let i = 0; i < n; i++) {
    const u = (i + rng()) / n;
    const d = Math.pow(A + u * (B - A), 1 / a1);
    const x = rng() * Lx, wx = ctx.x0 + x;
    const dens = (n * Math.pow(d, -p) / Z) / Lx;
    const r = clamp(Math.sqrt(cover / (Math.PI * dens)), 0.0015 * d, 0.07 * d);
    const S = Sx(x), dn = S.dn;
    const ax = 0.8 + 0.5 * rng();
    if (d < dn) {
      const y = groundAt(W, wx, d, S);
      const e = Math.max(0.4, r);
      const hx = (groundAt(W, wx + e, d, S) - y) / e, hd = (groundAt(W, wx, d + e, S) - y) / e;
      const nn = norm3(-hx, 1, hd), q = quatUpTo(nn[0], nn[1], nn[2]);
      const dr = roadD(S), ad = Math.abs(d - dr);
      let c, lift = 0;
      const tex = 0.93 + 0.14 * noise2(wx / 6, d / 4.5, ws + 16);
      if (ad < 3.1) {
        c = Math.abs(ad - 1.6) < 0.45 ? C.rut : C.road;
        c = mul3(c, tex);
      } else if (ad < 4.8) { c = mul3(C.snow, 0.96 * tex); lift = 0.35 * Math.sin((ad - 3.1) / 1.7 * Math.PI); }
      else if (S.hw > 0.97 && d > S.dq - 24) {
        // the quay: trodden snow, wheel tracks along it, bare wet patches toward its edge
        const tr = smooth(0.07, 0.025, Math.abs(noise2(wx / 70, d / 2.2, ws + 17) - 0.5));
        const wet = smooth(0.6, 0.72, noise2(wx / 14, d / 6, ws + 24)) * smooth(S.dq - 12, S.dq - 2, d);
        c = mul3(C.snow, 0.86 * tex);
        c = mix3(c, mul3(C.quay, 0.7), Math.max(0.65 * tr, 0.85 * wet));
      }
      else if (d > dn - 2.6 && noise1(wx / 40, ws + 18) > 0.5) c = jitter(C.stones, rng, 0.25);
      else c = mul3(C.snow, (0.6 + 0.4 * nn[1]) * tex * driftTone(W, wx, d));
      out(x, y + lift, -d, r * ax, r * 0.1, r * (1.8 - ax), c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], KIND.GROUND);
    } else {
      // the shore ice: a shelf along the shore, ragged at its edge, and loose floes beyond
      const fld = smooth(0.5, 0.75, noise1(wx / 700, ws + 23));
      const iw = 13 * smooth(0.42, 0.75, noise1(wx / 260, ws + 14)) * (0.6 + 0.8 * noise2(wx / 9, d / 7, ws + 19));
      if (d < dn + iw) {
        const crack = Math.abs(noise2(wx / 7, d / 5, ws + 20) - 0.5) < 0.04;
        const c = mul3(C.iceShelf, crack ? 0.55 : 0.85 + 0.25 * noise2(wx / 3, d / 3, ws + 21));
        out(x, LV + 0.06, -d, r * ax, r * 0.05, r * (1.8 - ax), c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.GROUND);
      } else if (d < dn + 40 + 110 * fld && noise2(wx / 9, d / 7, ws + 22) > 0.82 - 0.1 * fld) {
        // loose floes: a few off every shore, whole fields of them where the shore ice broke up
        const c = mul3(C.iceShelf, 0.8 + 0.2 * rng());
        out(x, LV + 0.05, -d, Math.min(r * ax * 0.7, 2.4), r * 0.05, Math.min(r * (1.8 - ax) * 0.7, 1.8), c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.GROUND);
      } else {
        out(x, LV, -d, r * ax * 1.2, r * 0.02, r * (1.8 - ax) * 1.6, C.water[0], C.water[1], C.water[2], veilO(d, cover * 1.5), 0, 0, 0, 1, KIND.GROUND);
      }
    }
    if (out.due()) yield;
  }
}
// The open water of the mid and far bands: a veil over the mirror, out to the wall's foot (end(wx)).
function* waterFill(ctx, out, W, dLo, dHi, n, end, p = 1.4, cover = 2.6) {
  const rng = ctx.rng, Lx = ctx.length;
  if (n <= 0) return;
  // never draw past the farthest place any column of water reaches, so few draws are wasted
  let em = dLo;
  for (let i = 0; i <= 64; i++) em = Math.max(em, end(i / 64 * Lx));
  dHi = Math.min(dHi, Math.max(em, dLo + 50));
  const a1 = 1 - p, A = Math.pow(dLo, a1), B = Math.pow(dHi, a1), Z = (B - A) / a1;
  let made = 0;
  for (let i = 0; i < n * 12 && made < n; i++) {
    const u = rng();
    const d = Math.pow(A + u * (B - A), 1 / a1);
    const x = rng() * Lx;
    if (d > end(x)) continue;
    const dens = (n * Math.pow(d, -p) / Z) / Lx;
    const r = clamp(Math.sqrt(cover / (Math.PI * dens)), 0.0015 * d, 0.07 * d);
    const ax = 0.8 + 0.5 * rng();
    out(x, LV, -d, r * ax * 1.3, r * 0.02, r * (1.8 - ax) * 1.6, C.water[0], C.water[1], C.water[2], veilO(d, cover * 2), 0, 0, 0, 1, KIND.GROUND);
    made++;
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// Out on the fjord (the mid band): islands joined by a bridge, a lighthouse on a skerry, the
// coastal ship, small boats, the hamlets at the far wall's foot
// ---------------------------------------------------------------------------------------------
const BCELL = 6400, LCELL = 4300, SCELL = 5600, FCELL = 1100, MBCELL = 900, MQCELL = 260;
function bridgeSite(W, i) {
  const r = makeRng(hashInts(W.ws, 500, i));
  if (r() > 0.55) return null;
  const cx = (i + 0.3 + 0.4 * r()) * BCELL, span = 300 + 220 * r();
  return { cx, span, dA: 560 + 420 * r(), dB: 560 + 420 * r(), RA: 70 + 50 * r(), RB: 60 + 60 * r(), HA: 16 + 22 * r(), HB: 16 + 22 * r(), seed: hashInts(W.ws, 501, i) };
}
function lighthouseSite(W, i) {
  const r = makeRng(hashInts(W.ws, 510, i));
  if (r() > 0.62) return null;
  return { wx: (i + 0.2 + 0.6 * r()) * LCELL, d: 380 + 460 * r(), seed: hashInts(W.ws, 511, i), tall: r() };
}
function shipSite(W, i) {
  const r = makeRng(hashInts(W.ws, 520, i));
  if (r() > 0.55) return null;
  return { wx: (i + 0.2 + 0.6 * r()) * SCELL, d: 680 + 650 * r(), dir: r() < 0.5 ? 1 : -1, seed: hashInts(W.ws, 521, i) };
}
// An island: a dome of rock and snow, drawn as its face to the line (columns up from the water to
// its skyline, the splats lying in the surface), so its outline is a clean line and never a ghost.
function* island(ctx, out, cx, dc, R, Hm, seed, n) {
  const rng = makeRng(seed), ws = seed & 0xffff;
  const area = 2 * R * Hm * 1.4;
  const s = Math.max(Math.sqrt(area / (1.8 * Math.max(20, n))), 0.0009 * dc);
  const fs = s * 1.8, Rz = R * 0.6;
  const dzAt = (hn, u2) => Rz * Math.sqrt(Math.max(0, (1 - Math.pow(hn, 1.25)) * (1 - u2)));
  for (let x = -R + s * 0.5; x < R; x += s) {
    const lx = cx + x;
    if (!inChunk(ctx, lx, s)) continue;
    const ux = x / R, u2 = ux * ux;
    const ht = Hm * Math.pow(Math.max(0, 1 - u2), 0.8) * (0.85 + 0.3 * noise1((cx + x) / 23, ws));
    if (ht < 0.8) continue;
    const m = Math.max(1, Math.round(ht * 1.3 / fs));
    for (let r = 0; r < m; r++) {
      const f = (r + 0.5) / m, h = ht * f;
      const dz = dzAt(f, u2), dz2 = dzAt(Math.min(1, f + 0.5 / m), u2);
      const dh = ht * 0.5 / m, ddz = dz - dz2, al = Math.hypot(dh, ddz);
      const tilt = Math.atan2(-ddz / al, dh / al);
      const snowy = f > 0.22 + 0.25 * noise2((cx + x) / 14, h / 6, ws + 1);
      const tree = f > 0.3 && noise2((cx + x) / 9, h / 4, ws + 2) > 0.68;
      const c = tree ? C.spruce : snowy ? mul3(C.snow, 0.72 + 0.28 * f) : mul3(C.rock, 0.8 + 0.4 * rng());
      let sf = 0.72 * 2 * al;
      if (r === m - 1) sf = Math.min(sf, al * 0.9);
      out(lx, LV + h, -(dc - dz), s * 0.72, Math.max(0.15, sf), s * 0.12, c[0], c[1], c[2], 1, Math.sin(tilt / 2), 0, 0, Math.cos(tilt / 2), KIND.GROUND);
      if (out.due()) yield;
    }
  }
}
function* bridgePiece(ctx, out, W, B, Ls, nIsland) {
  const m = mirrorOut(out), x0 = ctx.x0;
  const xA = B.cx - B.span / 2, xB = B.cx + B.span / 2;
  if (inChunk(ctx, xA - x0, B.RA + 20)) yield* island(ctx, m, xA - x0, B.dA, B.RA, B.HA, B.seed + 1, nIsland);
  if (inChunk(ctx, xB - x0, B.RB + 20)) yield* island(ctx, m, xB - x0, B.dB, B.RB, B.HB, B.seed + 2, nIsland);
  // the deck: from one island's shoulder to the other's, rising to a hump over the sound
  const xa = xA + B.RA * 0.35, xb = xB - B.RB * 0.35, ye = LV + Math.min(B.HA, B.HB) * 0.7 + 3, rise = 26;
  const P = (t) => [xa + (xb - xa) * t, ye + rise * Math.sin(Math.PI * t), B.dA + (B.dB - B.dA) * t];
  const dm = (B.dA + B.dB) / 2, r = Math.max(0.5, 0.0011 * dm);
  const seg = Math.max(6, r * 6), nS = Math.ceil((xb - xa) / seg);
  const so = tagOut(m, MOVE.STILL);
  for (let k = 0; k < nS; k++) {
    const [ax, ay, ad] = P(k / nS), [bx, by, bd] = P((k + 1) / nS);
    if (!inChunk(ctx, ax - x0, seg) && !inChunk(ctx, bx - x0, seg)) continue;
    strut(so, ax - x0, ay, -ad, bx - x0, by, -bd, r, [0.2, 0.2, 0.21], 2, 1, KIND.BUILDING);
    strut(so, ax - x0, ay - r * 2.2, -(ad + 0.5), bx - x0, by - r * 2.2, -(bd + 0.5), r * 0.8, [0.1, 0.1, 0.11], 2, 1, KIND.BUILDING);
  }
  // two towers, and the cables from their tops to the deck
  for (const t of [0.22, 0.78]) {
    const [tx, ty, td] = P(t);
    if (!inChunk(ctx, tx - x0, 200)) continue;
    const top = ty + 34;
    strut(so, tx - x0, LV, -td, tx - x0, top, -td, r * 1.4, [0.24, 0.24, 0.25], 6, 1, KIND.BUILDING);
    for (const t2 of [t - 0.18, t - 0.09, t + 0.09, t + 0.18]) {
      if (t2 < 0 || t2 > 1) continue;
      const [cx, cy, cd] = P(t2);
      strut(so, tx - x0, top - 1, -td, cx - x0, cy, -cd, r * 0.35, [0.3, 0.3, 0.31], 4, 1, KIND.WIRE);
    }
    if (Ls.on) glow(m, tx - x0, top + 0.6, td, RED, Math.max(0.4, lampR(td)), 0.2);
  }
  if (out.due()) yield;
  if (!Ls.on) return;
  // the lamps along the deck: a row along the line, chasing
  const nL = Math.max(4, Math.round((xb - xa) / 24));
  for (let k = 0; k <= nL; k++) {
    const [lx, ly, ld] = P(k / nL);
    if (!inChunk(ctx, lx - x0, 2)) continue;
    glow(m, lx - x0, ly + 4, ld - 1, [1.0, 0.88, 0.66], Math.max(0.35, lampR(ld)), 0.16, MOVE.CHASE);
  }
}
// The lighthouse on its skerry: a white tower with a red band, its gallery lit by the lantern, the
// lantern itself (a big light that answers the kick) and two faint beams laid out along the line,
// and the keeper's house at its foot with a lit window. scale: a tower of impossible height.
function* lighthousePiece(ctx, out, W, Lh, Ls, dz) {
  const m = mirrorOut(out), x = Lh.wx - ctx.x0, d = Lh.d, rng = makeRng(Lh.seed);
  if (!inChunk(ctx, x, 300)) return;
  facetRock(m, x, LV - 0.3, d, 22 + 8 * rng(), 4 + 2 * rng(), 12, { color: C.rock, rng, moss: 1, mossColor: C.snow, cracks: 0, seat: false, n: 380 });
  const giant = (dz.scale || 0) > 0.2 && Lh.tall < 0.7 * dz.scale;
  const H = giant ? 120 + 160 * (dz.scale || 0) : 22, R = giant ? 5 : 3.2, y0 = LV + 3.5;
  const so = tagOut(m, MOVE.STILL);
  const s = Math.max(0.3, faceS(out, d) * 0.9);
  const rows = Math.max(4, Math.round(H / (s * 1.3)));
  for (let r = 0; r < rows; r++) {
    const f = (r + 0.5) / rows, y = y0 + f * H, RR = R * (1 - 0.25 * f);
    const band = f > 0.55 && f < 0.72;
    const nA = Math.max(4, Math.round((Math.PI * 1.4 * RR) / (s * 1.3)));
    for (let k = 0; k < nA; k++) {
      const a = ((k + 0.5) / nA - 0.5) * Math.PI * 1.4;
      const c = mul3(band ? C.towerRed : C.tower, 0.55 + 0.45 * Math.cos(a - 0.4));
      so(x + Math.sin(a) * RR, y, -(d - Math.cos(a) * RR), Math.max(0.12, (Math.PI * 1.4 * RR / nA) * 0.64), (H / rows) * 0.64, 0.05, c[0], c[1], c[2], 1, 0, Math.sin(a / 2), 0, Math.cos(a / 2), giant ? KIND.SURREAL : KIND.BUILDING);
    }
    if (out.due()) yield;
  }
  const top = y0 + H;
  // the gallery and the lantern's dark cage and cap
  strut(so, x - R * 1.1, top + 0.2, -(d - R * 0.6), x + R * 1.1, top + 0.2, -(d - R * 0.6), 0.25, [0.1, 0.1, 0.1], 3, 1, KIND.BUILDING);
  so(x, top + 3.4, -d, R * 0.7, 0.5, R * 0.7, 0.12, 0.1, 0.1, 1, 0, 0, 0, 1, KIND.BUILDING);
  // the keeper's house
  yield* cabin(ctx, tagOut(m, chorus(Math.floor(rng() * 8))), x + 12, d + 2, { w: 8, dep: 6, h: 3.6, base: LV + 2.6, wall: C.whiteWood, lit: LIT_WHITE, rng, on: Ls.on, grd: () => LV + 2.6, litShare: 0.5 });
  if (!Ls.on) return;
  const lr = Math.max(0.9, 0.0022 * d);
  glow(m, x, top + 1.8, d - 0.3, [1.0, 0.97, 0.88], lr, 0.3, 0, 5);
  L(m, x, top - 1.2, d - R - 0.1, R * 1.1, 2.6, 0.1, LIT_WHITE, 0.4);
  // the beams: long faint light out along the line both ways (no motion class turns a light: it
  // stands still and flares on the kick)
  for (const sg of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const len = [22, 38, 60][k], o = [0.22, 0.11, 0.05][k], off = [26, 72, 140][k];
      // (in lengths of 25 m or so, each a chasing light: with a tempo the flare runs out along
      // the beam, which is as near as a light here comes to turning)
      const np = [2, 3, 5][k];
      for (let j = 0; j < np; j++) out(x + sg * (off + ((j + 0.5) / np - 0.5) * 2 * len * 0.8), top + 1.8 + sg * 0.6 * k, -(d - 2), len * 1.25 / np, 0.5 + 0.7 * k, 0.4, 1.0, 0.97, 0.86, o * 0.8, 0, 0, 0, 1, KIND.LIGHT, MOVE.CHASE);
    }
  }
}
// The coastal ship: a long black hull, white superstructure on four decks, a red funnel in a
// floodlight, rows of lit windows, a lamp-lit promenade rail (a chasing row), masthead and side
// lights. Rigid: STILL. (No motion class can carry a ship along the fjord: she lies still.)
function* coastalShip(ctx, out, W, Sp, Ls, lift = 0, kind = KIND.OTHER) {
  const m = mirrorOut(out), so = tagOut(m, MOVE.STILL), x = Sp.wx - ctx.x0, d = Sp.d, dir = Sp.dir;
  const len = 122, beam = 19, dS = d - beam / 2, rng = makeRng(Sp.seed);
  if (!inChunk(ctx, x, len)) return;
  const s = Math.max(0.6, faceS(out, d) * 1.1), y0 = LV + lift;
  const hullH = 8.5;
  yield* quad(so, x - len / 2, y0 - 0.5, -dS, 1, 0, 0, 0, 1, 0, len, hullH + 0.5, s, (a, b) => {
    const t = dir > 0 ? a : 1 - a;
    if (t > 0.9 && b < (t - 0.9) / 0.1 * 0.7) return null;
    if (t < 0.03 && b < 0.4) return null;
    return b < 0.12 ? C.hullRed : mul3(C.hull, 1 + 0.4 * b);
  }, kind);
  // the superstructure, deck on deck, shorter as it rises; the funnel aft
  const decks = 4, dh = 2.8;
  for (let k = 0; k < decks; k++) {
    const fa = 0.1 + 0.04 * k, fb = 0.78 - 0.08 * k;             // from the stern .. toward the bow
    const xa = dir > 0 ? x - len / 2 + fa * len : x + len / 2 - fb * len;
    const L2 = (fb - fa) * len;
    yield* quad(so, xa, y0 + hullH + k * dh, -(dS + 1.5 + k * 0.4), 1, 0, 0, 0, 1, 0, L2, dh, s, () => mul3(C.hullWhite, 0.85), kind);
  }
  const fx = x - dir * len * 0.22;
  yield* quad(so, fx - 3.5, y0 + hullH + decks * dh, -(d - 3.5), 1, 0, 0, 0, 1, 0, 7, 8, s, (a, b) => (b > 0.82 ? [0.05, 0.05, 0.05] : C.hullRed), kind);
  if (out.due()) yield;
  if (!Ls.on) return;
  // windows: a row on every deck and portholes in the hull
  const wr = Math.max(0.3, lampR(d) * 0.55);
  for (let k = 0; k < decks; k++) {
    const fa = 0.1 + 0.04 * k, fb = 0.78 - 0.08 * k;
    const xa = dir > 0 ? x - len / 2 + fa * len : x + len / 2 - fb * len, L2 = (fb - fa) * len;
    const dd = dS + 1.5 + k * 0.4 - 0.08, wy = y0 + hullH + k * dh + 1.4;
    for (let wx = xa + 1; wx < xa + L2 - 0.5; wx += 2.2) {
      if (rng() < 0.22) continue;
      L(m, wx, wy, dd, wr * 1.3, wr * 0.9, 0.04, rng() < 0.8 ? WIN : WIN2, 1);
    }
    // the white side in the glow of its own windows
    L(m, xa + L2 / 2, wy, dd + 0.02, L2 * 0.42, dh * 0.45, 0.05, LIT_WHITE, 0.1);
    if (out.due()) yield;
  }
  for (let wx = x - len * 0.42; wx < x + len * 0.42; wx += 3.1) if (rng() < 0.5) L(m, wx, y0 + 4.6, dS - 0.06, wr * 0.8, wr * 0.8, 0.04, WIN2, 1);
  // the promenade rail's lamps, chasing
  for (let wx = x - len * 0.36; wx < x + len * 0.3; wx += 6) glow(m, wx, y0 + hullH + 0.9, dS - 0.2, LAMP, wr * 0.9, 0.12, MOVE.CHASE);
  // the funnel floodlit, mast and side lights
  L(m, fx, y0 + hullH + decks * dh + 3.5, d - 3.56, 3.6, 3.4, 0.05, LIT_RED, 0.35);
  const mr = Math.max(0.3, lampR(d) * 0.9);
  // the masts: up from the top deck, pale, and lit along their length by the deck lights under them
  const yT = y0 + hullH + decks * dh, mrad = Math.max(0.22, 0.0007 * d);
  for (const [mx, mh] of [[x + dir * len * 0.33, 18], [x - dir * len * 0.1, 21]]) {
    const yb = mx === x + dir * len * 0.33 ? y0 + hullH : yT;
    strut(so, mx, yb, -d, mx, y0 + hullH + mh, -d, mrad, [0.62, 0.62, 0.6], 4, 1, kind);
    L(m, mx, (yb + y0 + hullH + mh) / 2, d - 0.3, mrad * 1.2, (y0 + hullH + mh - yb) / 2, mrad, LIT_WHITE, 0.22);
    glow(m, mx, y0 + hullH + mh + 0.3, d, WHITE, mr, 0.2);
  }
  glow(m, x + dir * len * 0.18, y0 + hullH + decks * dh, dS - 0.2, dir > 0 ? GREEN : RED, mr, 0.2);
  glow(m, x - dir * len * 0.5, y0 + hullH + 1, d, WHITE, mr * 0.8, 0.14);
}
// A hamlet at the far wall's foot: house lights on the apron and a short shore road of lamps.
function* hamlets(ctx, out, W, Ls, dLo, dHi) {
  if (!Ls.on) return;
  const m = mirrorOut(out), P = {};
  for (const { i } of cellsAround(ctx, FCELL, 300)) {
    const r = worldRng(ctx, 530, i);
    if (r() > 0.5) continue;
    const cx = (i + 0.3 + 0.4 * r()) * FCELL;
    wallAt(W, 0, cx, P);
    if (P.apH < 12 || P.H < 60) continue;
    const vA = P.apH / P.H, n = 3 + Math.floor(r() * 7);
    for (let k = 0; k < n; k++) {
      const wx = cx + (r() - 0.5) * 260, v = vA * (0.08 + 0.55 * r()), lit = r();
      const y = wallY(P, v), d = wallD(P, v) - 4;
      if (d < dLo || d > dHi || !inChunk(ctx, wx - ctx.x0, 2)) continue;
      const rr = lampR(d) * 0.9;
      L(m, wx - ctx.x0, y + 2.5, d, rr * 1.3, rr, 0.3, lit < 0.7 ? WIN : WIN2, 1);
      if (lit < 0.5) L(m, wx - ctx.x0 + 3.5, y + 2.5, d, rr * 1.3, rr, 0.3, WIN, 1);
    }
    // the shore road's lamps
    const ra = cx - 150 - 200 * r(), rb = cx + 150 + 200 * r();
    for (let wx = Math.ceil(ra / 38) * 38; wx < rb; wx += 38) {
      const x = wx - ctx.x0;
      if (!inChunk(ctx, x, 1)) continue;
      wallAt(W, 0, wx, P);
      if (P.apH < 8 || P.H < 40) continue;
      const v = (P.apH / P.H) * 0.06, d = wallD(P, v) - 3;
      if (d < dLo || d > dHi) continue;
      glow(m, x, wallY(P, v) + 5, d, SODIUM, lampR(d), 0.12, MOVE.CHASE);
    }
    if (out.due()) yield;
  }
}
function* midPieces(ctx, out, W, Ls, budgetIsland) {
  const dz = ctx.dials || {};
  for (const { i } of cellsAround(ctx, BCELL, 900)) {
    const B = bridgeSite(W, i);
    if (B && inChunk(ctx, B.cx - ctx.x0, B.span / 2 + 200)) yield* bridgePiece(ctx, out, W, B, Ls, budgetIsland);
  }
  for (const { i } of cellsAround(ctx, LCELL, 400)) {
    const Lh = lighthouseSite(W, i);
    if (Lh) yield* lighthousePiece(ctx, out, W, Lh, Ls, dz);
  }
  for (const { i } of cellsAround(ctx, SCELL, 200)) {
    const Sp = shipSite(W, i);
    if (Sp) yield* coastalShip(ctx, out, W, Sp, Ls);
  }
  // small boats out on the fjord with their lights
  for (const { i } of cellsAround(ctx, MBCELL, 20)) {
    const r = worldRng(ctx, 540, i);
    if (r() > 0.32) continue;
    const wx = (i + r()) * MBCELL, d = 340 + 700 * r();
    if (!inChunk(ctx, wx - ctx.x0, 10)) continue;
    yield* fishingBoat(ctx, mirrorOut(out), wx - ctx.x0, d, 12 + 6 * r(), r() < 0.5 ? 1 : -1, r, Ls);
  }
  // skerries, snow-capped
  for (const { i } of cellsAround(ctx, MQCELL, 30)) {
    const r = worldRng(ctx, 550, i);
    if (r() > 0.3) continue;
    const wx = (i + r()) * MQCELL, d = 330 + 1100 * Math.pow(r(), 1.5), rx = 5 + 14 * r();
    if (!inChunk(ctx, wx - ctx.x0, rx)) continue;
    facetRock(mirrorOut(out), wx - ctx.x0, LV - 0.3, d, rx, rx * (0.2 + 0.25 * r()), rx * 0.6, { color: C.rock, rng: r, moss: 1, mossColor: C.snow, cracks: 0, seat: false, n: 120 });
    if (out.due()) yield;
  }
  // topology: a fishing boat sailing through the air, its lights on, its image deep in the water
  if ((dz.topology || 0) > 0.2) {
    for (const { i } of cellsAround(ctx, 2600, 30)) {
      const r = worldRng(ctx, 560, i);
      if (r() > 0.25 + 0.5 * dz.topology) continue;
      const wx = (i + 0.5) * 2600, d = 380 + 500 * r(), lift = 40 + 60 * r();
      if (!inChunk(ctx, wx - ctx.x0, 12)) continue;
      const mo = mirrorOut(out);
      const o = wrapLike(out, (x, y, z, sx, sy, sz, rr, g, b, op, qx, qy, qz, qw, kind, mv) => mo(x, y + lift, z, sx, sy, sz, rr, g, b, op, qx, qy, qz, qw, kind === KIND.LIGHT ? KIND.LIGHT : KIND.SURREAL, mv));
      yield* fishingBoat(ctx, o, wx - ctx.x0, d, 16, r() < 0.5 ? 1 : -1, r, { on: true }, KIND.SURREAL);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// The bands
// ---------------------------------------------------------------------------------------------
function* trackside(ctx, emit) {
  const out = makeOut(ctx, emit), W = world(ctx), rng = ctx.rng, x0 = ctx.x0;
  const Sx = shoreTable(ctx, W, 10);
  out.limit = ctx.count * 0.25;
  // boulders under snow and birch scrub poking through it, beyond the plough's berm
  for (const { i } of cellsAround(ctx, 23, 3)) {
    const r = worldRng(ctx, 600, i);
    if (r() > 0.4) continue;
    const wx = (i + r()) * 23, d = 11 + 16 * r(), x = wx - x0;
    if (!inChunk(ctx, x, 2)) continue;
    const rx = 0.5 + 1.3 * r();
    facetRock(out, x, groundAt(W, wx, d) - 0.1, d, rx, rx * 0.5, rx * 0.7, { color: C.rock, rng: r, moss: 1, mossColor: C.snow, cracks: 0, n: 90 });
    if (out.due()) yield;
  }
  for (const { i } of cellsAround(ctx, 9, 2)) {
    const r = worldRng(ctx, 610, i);
    if (r() > 0.35) continue;
    const wx = (i + r()) * 9, d = 9 + 19 * r(), x = wx - x0, y = groundAt(W, wx, d);
    if (!inChunk(ctx, x, 1)) continue;
    const n = 3 + Math.floor(r() * 4);
    for (let k = 0; k < n; k++) strut(out, x, y - 0.1, -d, x + (r() - 0.5) * 1.2, y + 0.8 + 1.4 * r(), -(d + (r() - 0.5) * 0.8), 0.025, C.twig, 2, 1, KIND.TREE);
  }
  out.limit = Infinity;
  // the ground: ballast, the plough's berm, then the snow falling away toward the water
  const n = out.left();
  for (let i = 0; i < n; i++) {
    const d = 2.5 + Math.pow((i + rng()) / n, 1.3) * 28, x = rng() * ctx.length, wx = x0 + x;
    const r = clamp(0.1 + d * 0.028, 0.1, 1.2);
    let c, y;
    if (d < 3.7) { c = jitter(C.ballast, rng, 0.2); y = -0.3 + 0.05 * rng(); }
    else if (d < 4.2) { c = mul3(C.snow, 0.7); y = -0.25; }
    else if (d < 6.5) { const t = (d - 4.2) / 2.3; c = mul3(C.snow, 0.88 + 0.1 * rng()); y = -0.3 + 0.3 * Math.sin(t * Math.PI) + (groundAt(W, wx, 6.5, Sx(x)) + 0.3) * t * t; }
    else { const S = Sx(x); y = groundAt(W, wx, d, S); c = mul3(C.snow, (0.8 + 0.14 * noise2(wx / 5, d / 4, W.ws + 16) + 0.04 * rng()) * driftTone(W, wx, d)); }
    out(x, y, -d, r * (0.8 + 0.5 * rng()), r * 0.12, r * 0.8, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.GROUND);
    if (out.due()) yield;
  }
}

function* near(ctx, emit) {
  const out = makeOut(ctx, emit), W = world(ctx), Ls = lightState(ctx);
  const Sx = shoreTable(ctx, W);
  out.limit = ctx.count * 0.56;
  yield* road(ctx, out, W, Ls, Sx);
  yield* nearPieces(ctx, out, W, Ls);
  yield* slopeBits(ctx, out, W, Sx);
  out.limit = Infinity;
  yield* nearFill(ctx, out, W, Sx, 30, 300, out.left());
}

function* mid(ctx, emit) {
  const out = makeOut(ctx, emit, { zMargin: 150 }), W = world(ctx), Ls = lightState(ctx);
  const N = ctx.count;
  out.limit = N * 0.24;
  yield* midPieces(ctx, out, W, Ls, Math.round(N * 0.035));
  yield* hamlets(ctx, out, W, Ls, 300, 3000);
  out.limit = N * 0.93;
  const area = faceArea(ctx, W, 0, 300, 3000, null);
  const s0 = Math.sqrt(area.A / (FE * Math.max(1, N * 0.4)));
  yield* wallFace(ctx, out, W, 0, 300, 3000, N * 0.4, { area });
  yield* iceFalls(ctx, out, W, 0, 300, 3000, s0, false, (ctx.dials || {}).logic || 0);
  yield* wallFace(ctx, out, W, 0, 300, 3000, N * 0.2, { area, mirror: true });
  yield* iceFalls(ctx, out, W, 0, 300, 3000, s0 * 1.3, true);
  yield* apronTrees(ctx, out, W, 300, 3000, N * 0.04);
  out.limit = Infinity;
  // the water, out to the wall's foot (or on through a sound opening)
  const P = {}, ends = new Float32Array(61);
  for (let i = 0; i <= 60; i++) { wallAt(W, 0, ctx.x0 + i * ctx.length / 60, P); ends[i] = P.H < 20 ? 3000 : P.foot + 10; }
  const end = (x) => { const f = clamp(x / ctx.length * 60, 0, 59.999), i = Math.floor(f); return Math.max(ends[i], ends[i + 1]); };
  yield* waterFill(ctx, out, W, 300, 3000, out.left(), end);
}

function* far(ctx, emit) {
  const out = makeOut(ctx, emit, { zMargin: 700 }), W = world(ctx), Ls = lightState(ctx);
  const N = ctx.count, dLo = 3000, dHi = 14000;
  const hides = [null, makeHide(ctx, W, 1), makeHide(ctx, W, 2)];
  const areas = [0, 1, 2].map((k) => faceArea(ctx, W, k, dLo, dHi, hides[k]));
  // splats to each layer by how much of the window it fills (area over distance squared)
  const wts = areas.map((a) => a.A / (a.d * a.d));
  const tw = wts.reduce((a, b) => a + b, 0) || 1;
  const faceN = N * 0.86;
  out.limit = N * 0.97;
  for (let k = 0; k < 3; k++) {
    const nk = faceN * wts[k] / tw;
    if (nk < 30) continue;
    yield* wallFace(ctx, out, W, k, dLo, dHi, nk * 0.7, { area: areas[k], hide: hides[k] });
    yield* wallFace(ctx, out, W, k, dLo, dHi, nk * 0.3, { area: areas[k], hide: hides[k], mirror: true });
    if (k < 2) {
      const s0 = Math.sqrt(areas[k].A / (FE * Math.max(1, nk * 0.7)));
      yield* iceFalls(ctx, out, W, k, dLo, dHi, s0, false, k === 0 ? (ctx.dials || {}).logic || 0 : 0);
    }
  }
  out.limit = Infinity;
  // the water where the fjord runs on through an opening in its far wall, to the next range's foot
  const P = {}, ends = new Float32Array(121);
  for (let i = 0; i <= 120; i++) {
    const wx = ctx.x0 + i * ctx.length / 120;
    wallAt(W, 0, wx, P);
    let e = 3000 + 600;                                   // behind a standing wall: hidden, a token strip
    if (P.H < 20) { wallAt(W, 1, wx, P); e = P.H >= 20 ? P.foot + 20 : (wallAt(W, 2, wx, P).H >= 20 ? P.foot + 20 : 14000); }
    ends[i] = e;
  }
  const end = (x) => { const f = clamp(x / ctx.length * 120, 0, 119.999), i = Math.floor(f); return Math.max(ends[i], ends[i + 1]); };
  yield* waterFill(ctx, out, W, dLo, dHi, out.left(), end, 1.2, 2.4);
}

export const fjordBiome = {
  name: 'fjord',
  palette: PAL,
  terrain: TERRAIN,
  // clear arctic air: the far ranges stay crisp
  hazeDist: 14000,
  // the polar night, held: full dark with stars and the aurora (sky.js), for as long as it lasts
  hours: [22, 2.5],
  holdHours: true,
  gold: 0.15,
  horizon: 0.12,
  shares: { trackside: 0.08, near: 0.34, mid: 0.38, far: 0.2 },
  beatKinds: [],
  lightsOnKick: true,
  midHue: 0.12,
  sky: { stars: 1.4, deep: 1, milkyWay: 0.7, clear: 1, aurora: 1 },
  generators: { trackside, near, mid, far },
  seaAt: (wx, terrain) => seaAt(world({ terrain }), wx),
  ground: (wx, d, terrain) => groundFor(world({ terrain }), wx, d),
};

// For the shows (events.js), pure, drawing nothing. seaAt: the open water of the fjord at world x,
// as distances out from the line (near: past the shore and its floes; far: short of the first wall
// standing out of it; level: the water's height). ground: the height there, the walls included
// (each face found by halving along its profile).
function seaAt(W, wx) {
  const near = shoreAt(W, wx, {}).dn + 60;
  let far = 14000;
  for (let k = 0; k < 3; k++) { const P = wallAt(W, k, wx, {}); if (P.H > 40) { far = P.foot - 80; break; } }
  return far > near + 60 ? { near, far, level: LV } : null;
}
function groundFor(W, wx, d) {
  const S = shoreAt(W, wx, {});
  let y = d < S.dn ? groundAt(W, wx, d, S) : LV;
  for (let k = 0; k < 3; k++) {
    const P = wallAt(W, k, wx, {});
    if (d <= P.foot || P.H < 1) continue;
    let a = 0, b = 1;
    if (d >= wallD(P, 1)) a = 1;
    else for (let j = 0; j < 16; j++) { const m = (a + b) / 2; if (wallD(P, m) < d) a = m; else b = m; }
    y = Math.max(y, wallY(P, a));
  }
  return y;
}

// For scripts: the layout for a seed string. f = _debug.at('7'); f.list(0, 20000)
export const _debug = {
  at(seedStr) {
    const terrain = makeTerrain(hashString(String(seedStr)), TERRAIN);
    const W = world({ terrain });
    const P = {};
    return {
      W,
      wall: (k, wx) => ({ ...wallAt(W, k, wx, P) }),
      shore: (wx) => ({ ...shoreAt(W, wx, {}) }),
      // the face's colour at (wx, v) of layer k, P its profile there (as wall() gives it)
      colour(k, wx, v, Pw) {
        const dy = Pw.H, dd = wallDD(Pw, v), len = Math.hypot(dy, dd);
        const c = [0, 0, 0];
        wallColour(W, k, wx, v, Math.atan2(dy, dd) * 57.2958, dd / len, Pw, c);
        return c;
      },
      list(a, b) {
        const res = [];
        const each = (cell, fn, tag) => { for (let i = Math.floor(a / cell); i <= Math.floor(b / cell); i++) { const o = fn(W, i); if (o) res.push({ tag, x: Math.round(o.cx || o.wx), d: Math.round(o.dq || o.d || o.dA || 0) }); } };
        each(HCELL, harbour, 'harbour'); each(BCELL, bridgeSite, 'bridge'); each(LCELL, lighthouseSite, 'lighthouse'); each(SCELL, shipSite, 'ship');
        return res.sort((p, q) => p.x - q.x);
      },
    };
  },
};
