// The prop and ground kit: small composable splat emitters that biomes build scenery from.
//
// How to use it in a generator:
//
//   function* near(ctx, emit) {
//     const out = makeOut(ctx, emit);                  // counts, clips and paces every splat
//     yield* broadleaf(ctx, out, 40, 120, { height: 14 });
//     yield* fillGround(ctx, out, { color: (wx, d) => [0.3, 0.45, 0.2] });   // the rest of ctx.count
//   }
//
// Conventions shared by every function here:
// - Every emitter is a generator `function* (ctx, out, ...)` and is called with `yield*`. It yields
//   whenever `out` has emitted ~400 splats since the last yield, so callers never have to count.
// - Positions are chunk-local x (0..ctx.length) and `d`, the distance from the track (z = -d).
//   Ground height comes from ctx.terrain via groundY(), so everything stands on the shared terrain.
// - `out` drops splats outside the chunk's x range [0, length) and outside the band (with a small
//   margin), so an object can straddle a chunk border: generate it from a WORLD-hashed rng
//   (worldRng / cellsAround) in both chunks and each chunk keeps its own half. The two halves only
//   line up if both chunks generate the object identically, so never use ctx.rng for those.
// - Natural colours are capped at 0.8 per channel; only KIND.LIGHT splats may go above (lights
//   ignore the time-of-day tint in the shader). Shading is baked: see shade() and SUN.
// - Splat counts scale with the budget: `out.density` is ctx.count relative to the default budget,
//   and `detail(out, d)` gives a splat radius that reads as fine detail at distance d. Pass explicit
//   `n` (splat count) to any emitter to override.
// - The 15th emit argument is a KIND tag. The engine ignores it; scripts/check-biomes.mjs uses it to
//   tell masts, wires and trees from everything else.
//
// Index (details at each function):
//   makeOut(ctx, emit)                       the counting / clipping / pacing emitter every band starts with
//   worldSeed, worldRng, worldHash, cellsAround   world-x hashing so things line up across chunks
//   groundY, groundNormal, detail, shade, jitter  terrain lookups, splat sizing, baked light
//   fillGround(ctx, out, opts)               opaque ground discs over a band, sized from density
//   strip(ctx, out, path, len, opts)         lanes, tracks, paths: a flat strip along a path
//   blob(ctx, out, x, y, d, rx, ry, rz, opts)    shaded ellipsoid cloud: crowns, bushes, rocks
//   stick(ctx, out, x, y, d, h, r, opts)     trunks, posts, poles
//   broadleaf / conifer(ctx, out, x, d, opts)    trees; bush(ctx, out, x, d, w, h, opts)
//   hedge(ctx, out, path, len, opts)         hedgerows and tree lines along any path
//   house(ctx, out, x, d, opts)              box building with pitched roof, windows, chimney
//   tower / church(ctx, out, x, d, opts)     square tower (battlements or spire); nave + tower
//   mast(ctx, out, x, d, opts); wires(ctx, out, span, list); overheadLine(ctx, out, beat, opts)
//   fence(ctx, out, d, opts)                 post-and-wire fence on world-x posts
//   lamp(ctx, out, x, y, d, color, opts)     a light source (ignores the time-of-day tint)
//   rock(ctx, out, x, d, r, opts)            a boulder on the ground (facetRock at the ground height)
//   facetRock(out, x, y0, d, rx, ry, rz, opts)   stone: flat hard-edged facets, any size, any budget
//   strut(out, ax, ay, az, bx, by, bz, r, c, n)   a thin straight member; quatXTo(vx, vy, vz)
//   blade(out, hx, hy, z, len, angle, r0, r1, c, n)  one blade of a rotor that turns (MOVE.SPIN)
//   floatingIsland(ctx, out, x, y, d, r, opts); monolith(ctx, out, x, d, opts)   surreal pieces
import { hashInts, makeRng, noise1, noise2 } from '../rng.js';

// Splats per chunk for each band at the default budget of 600k (see layers.js shares).
export const NOMINAL = { trackside: 49000, near: 57000, mid: 33000, far: 20000 };

// What a splat is, for checks (and possible future per-kind effects).
export const KIND = { GROUND: 0, MAST: 1, WIRE: 2, TREE: 3, BUILDING: 4, HEDGE: 5, FENCE: 6, ROCK: 7, LIGHT: 8, SURREAL: 9, OTHER: 10 };
// Motion classes: an optional 16th emit argument. The shader moves a tagged splat (sparkPatch.js):
//   FLAG      flutters, by an amount in proportion to its own size (flags, banners, pennants)
//   TRAFFIC_n a continuous line of small light splats over lane n (0 = fast lane, 2 = lorries).
//             The shader lights only the splats under a vehicle's lamps, and the vehicles run
//             along the line. A red line runs the train's way, any other colour against it.
//             Must be KIND.LIGHT, about 1.2 m apart, with no gaps (a gap swallows vehicles).
//   SPIN_n    (the same numbers as TRAFFIC_n, on a splat that is NOT a light) a piece of a blade on
//             a rotor facing the track: it turns about the rotor's hub. Only through blade() below.
//             SPIN: a big wind turbine (13 turns a minute); SPIN_FAST: a wind pump.
//   FLY       (the same number as TRAFFIC_2, on a splat that is NOT a light) a flying thing: it moves
//             along the line relative to the land and flaps. Only through flightCell(), flyBody()
//             and flyWing() below.
//   VAPOUR    billows slowly (plumes, mist, cloud streamers, smoke)
//   BEAT      does not move, but swells on each beat of the music: for plants and things. By
//             default everything above eye level answers the beat; a biome that sets beatKinds (a
//             list of KINDs, e.g. [KIND.TREE, KIND.BUILDING]) switches that off and has those kinds,
//             plus anything tagged BEAT by hand, answer it instead. Lights always do.
//   FLASH     does not move or swell, but brightens on each beat: for people and animals, on
//             whom a swell looks uncanny.
//   SOLID     does not move, and is not scattered by the dreamlike level's "matter" dial (which
//             throws every other splat about, further the further away it is, when the music is
//             loud). For things that hang alone against the sky, where a scatter leaves specks.
//   CHORUS    many small things that answer the beat in groups: each splat names one of eight groups
//             (pass chorus(g), below, not MOVE.CHORUS itself) and on every beat a different three
//             or so of the eight swell, rise and brighten, every member of a group together. For
//             a meadow's flowers, one group per colour. A chorus splat is always drawn opaque.
//   SWAY      standing crops and grasses: each piece leans along the line in proportion to its height
//             above its root, swinging once for every two beats of the music as a wave that runs
//             across the field, with a nudge on each beat. Only through swayBlob() and swayStrut()
//             below (the thin axis carries the height above the root).
//   STILL     does nothing on the beat, whatever its KIND and however high it stands: for rigid
//             things (vehicles, boats, carts, machines, bales, crates). A swell lifts each splat
//             by a share of its own size, so a rigid thing built from big and small pieces comes
//             apart on every beat. (Unlike SOLID, it is still scattered at the dreamlike level.)
//   GROVE     big things that answer the beat in turns: each splat names one of four groups (pass
//             grove(g), below, not MOVE.GROVE itself) and on every beat one or two of the four
//             swell as BEAT things do, hop a third of a metre and light up (dark things by
//             half, bright ones a little), on the kick's pulse. What shows is the contrast
//             between neighbours: a stand that answers all together shows nothing. So for a
//             forest, give each kind of tree a pair of groups two apart (never on together) and
//             let a tree take one or the other from its place, so that neighbours of one kind
//             alternate. Tag every splat of a tree, trunk and crown, with its tree's one group.
//   RIDE      a rider on the ground (a cyclist): carried along the line at about a sixth of the
//             train's speed, and brightens on the beat like FLASH. Only through rideCell() below.
//   FALL      falls, and comes round again at the top of a 16 m column about the eye's height: a
//             round splat is snow (1.3 m/s, with a sway), a splat at least 2.5 times taller than
//             wide is rain (9 m/s, straight). Scatter them evenly through a slab of air 16 m tall
//             (from 3.4 m below rail level to 12.6 m above), each at its own distance.
//   CHASE     a lamp's light (KIND.LIGHT, a channel >= 0.97) in a row of lamps that chase at the
//             music's tempo: while the music has a tempo lock, each lamp flares (to full brightness
//             and half as large again) once every two beats and rests at 55% between, each a little
//             after the lamp behind it, so a wave of light runs along the line (209 m from one crest
//             to the next). With no lock it is exactly an untagged light, beat swell included.
//             lamp() below tags its light with it. A biome that draws its own lamps tags every
//             light splat of the lamp (the bright core and its halo alike) by passing MOVE.CHASE as
//             the 16th argument of out(), e.g.
//               out(x, y, -d, s, s, s, 1, 0.85, 0.55, 1, 0, 0, 0, 1, KIND.LIGHT, MOVE.CHASE);
//             and leaves the post and the lamp's dark housing untagged. Where the flare falls is a
//             matter of the lamp's place along the line, so lamps strung along the line (street
//             lamps, station and motorway lamps) read as a chase; a cluster at one x flares as one.
//             Not for lit windows, signs or vehicles.
// Leave it out and the splat stays still.
export const MOVE = { NONE: 0, FLAG: 1, TRAFFIC_0: 2, TRAFFIC_1: 3, TRAFFIC_2: 4, SPIN: 2, SPIN_FAST: 3, FLY: 4, VAPOUR: 5, BEAT: 6, FALL: 7, FLASH: 8, RIDE: 9, SOLID: 10, CHORUS: 11, SWAY: 12, STILL: 13, CHASE: 14, GROVE: 15 };
// A grove tag for group g (0..3): pass grove(g) as the motion class.
export const grove = (g) => MOVE.GROVE | ((g & 3) << 4);
// A chorus tag for group g (0..7): pass chorus(g) as the motion class.
export const chorus = (g) => MOVE.CHORUS | ((g & 7) << 4);

// Direction toward the sun for baked shading: high, to the left (-x) and on the camera's side
// (+z), so the faces the window sees are lit and tops are brightest.
export const SUN = norm3(-0.4, 0.8, 0.45);

const NAT_MAX = 0.8;   // natural surfaces stay below the shader's light-source threshold

// ---------------------------------------------------------------------------------------------
// Small maths
// ---------------------------------------------------------------------------------------------
export function norm3(x, y, z) { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; }
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (e0, e1, v) => { const t = clamp((v - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
export function mix3(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
export function mul3(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }

// Quaternions as [x, y, z, w].
export const Q_ID = [0, 0, 0, 1];
export function quatAxis(ax, ay, az, angle) { const s = Math.sin(angle / 2); return [ax * s, ay * s, az * s, Math.cos(angle / 2)]; }
export const quatYaw = (a) => quatAxis(0, 1, 0, a);     // turn about the vertical
export const quatRoll = (a) => quatAxis(0, 0, 1, a);    // tilt in the x-y plane (wires along x)
export const quatPitch = (a) => quatAxis(1, 0, 0, a);   // tilt in the y-z plane (roof pitches)
export function quatMul(a, b) {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}
// Rotation taking +y to the unit vector n (for discs lying on sloped ground).
export function quatUpTo(nx, ny, nz) {
  const w = 1 + ny;
  if (w < 1e-6) return [1, 0, 0, 0];
  const l = Math.hypot(nz, nx, w);
  return [nz / l, 0, -nx / l, w / l];
}
// Rotate a vector (x, z) in the ground plane by yaw a (matching quatYaw).
// Rotation taking +x to the unit vector v: an elongated splat lying along v (ellipsoids are
// symmetric, so v and -v are the same splat).
export function quatXTo(vx, vy, vz) {
  if (vx < 0) { vx = -vx; vy = -vy; vz = -vz; }
  const w = 1 + vx, l = Math.hypot(vz, vy, w);
  return [0, -vz / l, vy / l, w / l];
}
// A straight thin member from a to b (chunk-local x, y, z): n elongated splats laid end to end
// along it, r thick. Use it for anything thin and straight: lattice steel, cords, poles, rails,
// gantries, lamp columns. Size r from distance (about 0.0005 * d, with a floor near 0.05 m) so the
// member stays a line at any range; a thin thing drawn as round blobs or as a translucent panel
// turns to fuzz. c is [r, g, b]; kind defaults to KIND.MAST.
export function strut(out, ax, ay, az, bx, by, bz, r, c, n = 2, alpha = 1, kind = KIND.MAST) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz) || 1e-6;
  const q = quatXTo(dx / len, dy / len, dz / len), sl = (len / n) * 0.45;   // short enough that the ends do not spike past the joints
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    out(ax + dx * t, ay + dy * t, az + dz * t, sl, r, r, c[0], c[1], c[2], alpha, q[0], q[1], q[2], q[3], kind);
  }
}
// One blade of a rotor that faces the track and turns (MOVE.SPIN*): from the hub (hx, hy, z) out to
// `len` at `angle` (radians, anticlockwise from +x as the window sees it), r0 thick at the root and
// r1 at the tip, in n pieces. Colours must stay natural (every channel below 0.86): a light with
// these classes is traffic. The pieces' thin axis is spoken for (see sparkPatch.js), so a blade has
// no depth of its own: draw the hub and anything behind it separately.
export function blade(out, hx, hy, z, len, angle, r0, r1, c, n = 3, kind = KIND.OTHER, move = MOVE.SPIN) {
  const ca = Math.cos(angle), sa = Math.sin(angle), qz = Math.sin(angle / 2), qw = Math.cos(angle / 2);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, rho = len * t;
    out(hx + ca * rho, hy + sa * rho, z, (len / n) * 0.62, r0 + (r1 - r0) * t, rho / 100, Math.min(c[0], 0.82), Math.min(c[1], 0.82), Math.min(c[2], 0.82), 1, 0, 0, qz, qw, kind, move);
  }
}
// Things that fly (MOVE.FLY). A bird or a flock lives in one 24 m cell of the line: flightCell(wx)
// gives the cell's middle (stand the bird or the flock's middle there, everything within 10 m of
// it) and `dir`, the way everything in that cell flies and so must face: +1 with the train, -1
// against it. The shader then carries the cell's splats along the line at the bird's own speed
// over the ground, a share of the train's by its kind (below) and the same either way: so they
// fall back through the window at half to two thirds of the land's rate, or pass at one and a
// half times it, flying the other way. Everything that flies keeps within 120 m of the track.
// How a bird beats its wings: FLIGHT.x as the last argument of flyBody and flyWing, the same one
// for every piece of a bird.
//   BURST   (the default) small birds: quick beats in bursts, every wing in the cell snapping
//           between two frames together (drawn with the wings UP: the beat drops each piece
//           1.7 times its lift, so below the root, and brings it back).
//   STEADY  geese, swans, herons, cranes: one smooth beat that never stops (drawn with the wings
//           UP, carried down by 1.7 times the lift and back, twice a second), running down a
//           skein as a wave (each bird a little after the one ahead of it), and a slow bob.
//           They fly at about half the train's speed (0.5 to 0.56; small birds 0.33 to 0.43).
//   SOAR    eagles, buzzards, vultures, storks on a thermal: the wings held as drawn (draw them
//           in the glide), and every twelve seconds or so two slow beats that carry each piece
//           from a third of its lift above where it is drawn to a little more than its lift
//           below. Give the pieces lift in proportion to their distance out
//           from the body (through rootY: the piece's own height less the lift you want), none
//           to the body and tail. They fly at 0.3 to 0.4 of the train's speed.
//   FAST    parrots, macaws, swifts, kingfishers: wings that never stop (drawn UP, as BURST), and
//           the most speed: about 0.6 of the train's (0.55 to 0.63). (They once did 0.8 and hung
//           in the window; the owner: "practically hovering, which doesn't feel right".)
export const FLIGHT = { BURST: 0, STEADY: 1, SOAR: 2, FAST: 3 };
export const FLY_CELL = 24;
export function flightCell(wx) {
  const c = Math.round(wx / FLY_CELL);
  return { wx: c * FLY_CELL, dir: (((c % 2) + 2) % 2) === 0 ? 1 : -1 };
}
// Things that ride along the ground (MOVE.RIDE): the same cells as flight. rideCell(wx) gives the
// cell's middle and `dir`, the way everything standing in that cell travels and so must face. The
// shader carries every RIDE splat in the cell along the line by up to a fifth of the distance
// between the cell and the eye (about 60 m either way at the edges of the view), so what it rides
// on must run straight and level along the line for that far, and the rider keeps within 8 m of
// the cell's middle. Tag every splat of the rider and the machine with MOVE.RIDE.
export const rideCell = flightCell;
// A piece of a flying thing's body: an ellipsoid sx long (along x) and sy high. Keep colours natural.
export function flyBody(out, x, y, z, sx, sy, c, q = Q_ID, kind = KIND.OTHER, flight = 0) {
  out(x, y, z, sx, sy, 0.0004, Math.min(c[0], 0.82), Math.min(c[1], 0.82), Math.min(c[2], 0.82), 1, q[0], q[1], q[2], q[3], kind, MOVE.FLY | ((flight & 3) << 4));
}
// A piece of wing from a to b, r thick, drawn with the wings UP: rootY is the height of the wing
// root on the body. In bursts the shader drops each piece as far below the root as it stands above
// it (the second frame of the flap) and brings it back.
export function flyWing(out, ax, ay, az, bx, by, bz, r, c, n, rootY, kind = KIND.OTHER, flight = 0) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz) || 1e-6;
  const q = quatXTo(dx / len, dy / len, dz / len), sl = (len / n) * 0.5;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, y = ay + dy * t;
    out(ax + dx * t, y, az + dz * t, sl, r, Math.max(0.02, y - rootY) / 50, Math.min(c[0], 0.82), Math.min(c[1], 0.82), Math.min(c[2], 0.82), 1, q[0], q[1], q[2], q[3], kind, MOVE.FLY | ((flight & 3) << 4));
  }
}
// Things that sway (MOVE.SWAY): standing corn, tall grass, reeds. rootY is the height of the ground
// the plant stands in; a piece leans by up to a fifth of its height above that. Keep colours natural.
// swayBlob: an ear, a flower head or a tuft, sx wide and sy high (it has no depth of its own: the
// shader gives it sy). swayStrut: a stalk or a leaf from a to b, r thick, in n pieces.
export function swayBlob(out, x, y, z, sx, sy, c, rootY, kind = KIND.OTHER, alpha = 1) {
  out(x, y, z, sx, sy, Math.max(0.02, y - rootY) / 50, Math.min(c[0], 0.82), Math.min(c[1], 0.82), Math.min(c[2], 0.82), alpha, 0, 0, 0, 1, kind, MOVE.SWAY);
}
export function swayStrut(out, ax, ay, az, bx, by, bz, r, c, n, rootY, kind = KIND.OTHER) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz) || 1e-6;
  const q = quatXTo(dx / len, dy / len, dz / len), sl = (len / n) * 0.5;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, y = ay + dy * t;
    out(ax + dx * t, y, az + dz * t, sl, r, Math.max(0.02, y - rootY) / 50, Math.min(c[0], 0.82), Math.min(c[1], 0.82), Math.min(c[2], 0.82), 1, q[0], q[1], q[2], q[3], kind, MOVE.SWAY);
  }
}
// A vehicle's body on a lane of traffic (MOVE.TRAFFIC_n). The lamps of the vehicles are a line of
// light splats along the lane (see TRAFFIC_n above); a body is more lines laid along the same lane,
// one line for each part of a body, with a splat at every position the lamp line has one (the same
// world x, the same spacing `st`, no gaps). The shader shows a body splat only where a vehicle
// is, as that part of it, in that vehicle's own paint, and slides it so the body glides rigidly.
//   part   BODY.LOWER  the body's lower half, the whole length of the vehicle (4.2 m; a lorry 13 m)
//          BODY.CABIN  a car's glass, set a little behind its middle; a lorry's cab at its front
//          BODY.BOX    a lorry's box, behind the cab: lay two or three lines of it, one above the
//                      other, up to about 3.6 m; cars show nothing of it
//          BODY.WHEEL  a wheel under each end
//   y      the middle of the part above the road at that place; ry its half height
//   st     the lamp line's spacing along the lane (the splat is 0.72 st long, as a lamp splat is)
//   sameWay  true where the lane runs the train's way (the lamp line there is red)
//   lane   0..2, the same n as the lamp line's TRAFFIC_n
// The shader draws the markers near a vehicle in to it, closer together and smaller than they are
// laid (a car's in two staggered rows), so a body has an edge; and makes each 0.85 m deep. Keep the lines at the lamp line's distance (or within
// half a metre of it), and lay them wherever the lamp line is laid: a body needs its lamps.
export const BODY = { LOWER: 1, CABIN: 2, BOX: 3, WHEEL: 4 };
export function trafficBody(out, x, y, z, st, ry, part, sameWay, lane, q = Q_ID) {
  return out(x, y, z, st * 0.72, ry, part / 50, 0.2, sameWay ? 0.1 : 0.6, 1.0, 1, q[0], q[1], q[2], q[3], KIND.LIGHT, MOVE.TRAFFIC_0 + (lane % 3));
}
export function rotY(x, z, a) { const c = Math.cos(a), s = Math.sin(a); return [c * x + s * z, -s * x + c * z]; }

// ---------------------------------------------------------------------------------------------
// The output wrapper, seeds and world cells
// ---------------------------------------------------------------------------------------------

// Wraps the engine's emit: clips to the chunk and band, caps colours, counts, and paces yields.
//   out(x, y, z, sx, sy, sz, r, g, b, opacity, qx, qy, qz, qw, kind, move) -> true if kept
//   out.n        splats emitted so far          out.due()   true every ~400 splats (then yield)
//   out.density  ctx.count / default count      out.left()  splats still wanted to reach ctx.count
//   out.limit    splats beyond this are dropped (default Infinity)
// opts.zMargin widens the band clip (default 4% of the far edge) so objects can overhang slightly.
// opts.detailK scales detail() for the whole band: use it to keep props inside the band's budget.
export function makeOut(ctx, emit, opts = {}) {
  const L = ctx.length;
  const m = opts.zMargin != null ? opts.zMargin : 0.04 * ctx.zFar;
  const dLo = Math.max(2.4, ctx.zNear - m), dHi = ctx.zFar + m;
  let since = 0;
  const out = (x, y, z, sx, sy, sz, r, g, b, o = 1, qx = 0, qy = 0, qz = 0, qw = 1, kind = KIND.OTHER, move = 0) => {
    if (out.n >= out.limit || !(x >= 0 && x < L)) return false;
    const d = -z;
    if (!(d >= dLo && d <= dHi)) return false;
    const cap = kind === KIND.LIGHT ? 1 : NAT_MAX;
    emit(x, y, z, sx, sy, sz, clamp(r, 0, cap), clamp(g, 0, cap), clamp(b, 0, cap), clamp(o, 0, 1), qx, qy, qz, qw, kind, move);
    out.n++; since++;
    return true;
  };
  out.n = 0;
  out.limit = Infinity;     // a hard stop: set it while placing props so the ground fill always gets its share
  out.ctx = ctx;
  out.density = ctx.count / (NOMINAL[ctx.layer] || ctx.count);
  out.detailK = opts.detailK || 1;   // > 1 makes every prop coarser (fewer, larger splats) in this band
  out.due = () => { if (since >= 400) { since = 0; return true; } return false; };
  out.left = () => Math.max(0, ctx.count - out.n);
  // Emit with a quaternion given as an array (or null for none).
  out.q = (x, y, z, sx, sy, sz, c, o, q, kind) => out(x, y, z, sx, sy, sz, c[0], c[1], c[2], o, q ? q[0] : 0, q ? q[1] : 0, q ? q[2] : 0, q ? q[3] : 1, kind);
  return out;
}

// Kit emitters accept either an `out` from makeOut() or the engine's raw `emit`; a raw emit is
// wrapped once (cached per emit function, so counting and pacing are shared across calls).
const wrapped = new WeakMap();
export function asOut(ctx, e) {
  if (e && e.due) return e;
  let o = wrapped.get(e);
  if (!o) { o = makeOut(ctx, e); wrapped.set(e, o); }
  return o;
}

// A 32-bit number that depends only on the world seed. ctx carries no seed, but the terrain is
// built from it and terrain.stretch(i, 1, salt) at an integer i is a pure hash of (seed, salt).
const seedCache = new WeakMap();
export function worldSeed(ctx) {
  let s = seedCache.get(ctx.terrain);
  if (s == null) { s = Math.floor(ctx.terrain.stretch(0, 1, 7919) * 4294967296) >>> 0; seedCache.set(ctx.terrain, s); }
  return s;
}
// A deterministic rng for a world thing (a cell, a hedge piece, a building), the same in every chunk.
export function worldRng(ctx, ...ints) { return makeRng(hashInts(worldSeed(ctx), ...ints.map((v) => Math.floor(v)))); }
// A 0..1 hash of world integers.
export function worldHash(ctx, ...ints) { return hashInts(worldSeed(ctx), ...ints.map((v) => Math.floor(v))) / 4294967296; }

// World cells of `size` metres that overlap this chunk widened by `margin` metres.
// Yields { i, wx0, x } where x is the chunk-local start of the cell.
export function* cellsAround(ctx, size, margin = 0) {
  const a = Math.floor((ctx.x0 - margin) / size), b = Math.floor((ctx.x0 + ctx.length + margin) / size);
  for (let i = a; i <= b; i++) yield { i, wx0: i * size, x: i * size - ctx.x0 };
}

// ---------------------------------------------------------------------------------------------
// Ground helpers
// ---------------------------------------------------------------------------------------------
export function groundY(ctx, x, d) { return ctx.terrain.height(ctx.x0 + x, d); }
// Upward unit normal of the terrain at (x, d), in splat space (z = -d).
export function groundNormal(ctx, x, d, e = Math.max(0.5, d * 0.01), h = groundY(ctx, x, d)) {
  const hx = (groundY(ctx, x + e, d) - h) / e, hd = (groundY(ctx, x, d + e) - h) / e;
  return norm3(-hx, 1, hd);
}
// A splat radius that reads as fine detail at distance d (about 3 px at 1080p), adjusted for budget.
export function detail(out, d, k = 1) { return Math.max(0.025, 0.0032 * d * k * out.detailK / Math.sqrt(out.density)); }

// Baked light: brightness for a surface normal, with an ambient floor. Returns colour * factor.
export function shade(c, nx, ny, nz, amb = 0.58, sun = 0.55) {
  const l = Math.max(0, nx * SUN[0] + ny * SUN[1] + nz * SUN[2]);
  const k = amb + sun * l;
  return [c[0] * k, c[1] * k, c[2] * k];
}
// Multiply a colour by 1 ± j at random (natural variation).
export function jitter(c, rng, j = 0.12) { const k = 1 + j * (rng() * 2 - 1); return [c[0] * k, c[1] * k, c[2] * k]; }

// Covers the ground of a band with flat discs, sized from the local density so it stays opaque at
// any budget. Sample density falls as d^-power (screen area falls faster than ground area).
//   opts.n        splat count (default: everything still wanted, out.left())
//   opts.dNear/dFar  distance range (default: the band)    opts.x0/x1  chunk-local x range
//   opts.color(wx, d, rng, x, groundHeight) -> [r,g,b] (unshaded; slope shading is applied here)
//   opts.cover    overlap factor (3 ≈ opaque); opts.power; opts.minR/maxR (as a fraction of d)
//   opts.lift     metres added to the terrain height (e.g. a crop canopy); opts.kind
//   opts.slope    align discs to the terrain slope (true by default; costs two extra height calls)
//   opts.rng      rng to use (default ctx.rng: ground fill is chunk-local and need not match)
export function* fillGround(ctx, out, opts = {}) {
  out = asOut(ctx, out);
  out.limit = Infinity;
  const n = Math.floor(opts.n != null ? opts.n : out.left());
  if (n <= 0) return;
  const rng = opts.rng || ctx.rng;
  const dn = opts.dNear != null ? opts.dNear : ctx.zNear, df = opts.dFar != null ? opts.dFar : ctx.zFar;
  const xa = opts.x0 != null ? opts.x0 : 0, xb = opts.x1 != null ? opts.x1 : ctx.length;
  const p = opts.power != null ? opts.power : 1.5, cover = opts.cover || 3;
  const minR = opts.minR || 0.0015, maxR = opts.maxR || 0.08;
  const slope = opts.slope !== false, lift = opts.lift || 0, kind = opts.kind != null ? opts.kind : KIND.GROUND;
  const flat = opts.flat || 0.12, opacity = opts.opacity || 1;
  const L = xb - xa;
  // inverse CDF of pdf ∝ d^-p on [dn, df]
  const a1 = 1 - p;
  const A = Math.abs(a1) < 1e-6 ? 0 : Math.pow(dn, a1), B = Math.abs(a1) < 1e-6 ? 0 : Math.pow(df, a1);
  const Z = Math.abs(a1) < 1e-6 ? Math.log(df / dn) : (B - A) / a1;
  const sample = (u) => (Math.abs(a1) < 1e-6 ? dn * Math.pow(df / dn, u) : Math.pow(A + u * (B - A), 1 / a1));
  for (let i = 0; i < n; i++) {
    // stratify u a little so thin budgets still spread evenly
    const u = (i + rng()) / n;
    const d = sample(u);
    const x = xa + rng() * L;
    const dens = (n * Math.pow(d, -p) / Z) / L;             // splats per square metre here
    const r = clamp(Math.sqrt(cover / (Math.PI * dens)), minR * d, maxR * d);
    const wx = ctx.x0 + x;
    const y = ctx.terrain.height(wx, d) + lift;
    let c = opts.color ? opts.color(wx, d, rng, x, y - lift) : ctx.palette.ground;
    let q = Q_ID;
    if (slope) {
      const nn = groundNormal(ctx, x, d, Math.max(0.5, r), y - lift);
      q = quatUpTo(nn[0], nn[1], nn[2]);
      c = shade(c, nn[0], nn[1], nn[2], 0.72, 0.36);
    }
    const ax = 0.8 + 0.5 * rng();
    out.q(x, y, -d, r * ax, r * flat, r * (1.8 - ax), c, opacity, q, kind);
    if (out.due()) yield;
  }
}

// A flat strip on the ground along a path (lanes, tracks, streams, chalk paths).
//   path(t) -> [x, d] for t in 0..1 (chunk-local x); len = path length in metres.
export function* strip(ctx, out, path, len, opts = {}) {
  out = asOut(ctx, out);
  const width = opts.width || 3, color = opts.color || [0.5, 0.48, 0.42];
  const rng = opts.rng || ctx.rng;
  const d0 = path(0.5)[1];
  const r = opts.r || Math.max(width * 0.35, detail(out, d0, 1.6));
  const n = Math.max(2, Math.round(opts.n || (len * width) / (r * r * 1.2)));
  for (let i = 0; i < n; i++) {
    const t = (i + rng()) / n;
    const [x, d] = path(t);
    const off = (rng() - 0.5) * width * 0.6;
    const dd = d + off;
    const y = groundY(ctx, x, dd) + (opts.lift || 0.03);
    out.q(x, y, -dd, r, r * 0.08, r, jitter(color, rng, 0.08), 1, null, KIND.GROUND);
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// Vegetation
// ---------------------------------------------------------------------------------------------

// A cloud of splats over an ellipsoid, shaded from its surface normal: the building block of
// crowns, bushes, hedges and rocks. Only the camera-facing (+z) and upper parts get most splats.
//   opts: { n, color, inner (darkening toward the core, 0..1), opacity, kind, rng, size (splat radius) }
export function* blob(ctx, out, x, y, d, rx, ry, rz, opts = {}) {
  out = asOut(ctx, out);
  const rng = opts.rng || ctx.rng;
  const n = Math.max(1, Math.round(opts.n || 30));
  const c0 = opts.color || ctx.palette.foliage || [0.2, 0.32, 0.14];
  const area = 2 * Math.PI * (rx * ry + ry * rz + rx * rz) / 3 * 1.2;
  // never let one splat be much bigger than the thing it draws (a far tree is 3 splats, not a smear)
  // (and never under about 0.0006 * d, unless the blob itself is smaller: the GPU dims splats much
  // under a pixel, and a far crown of specks turns into a faint haze)
  const s = opts.size || Math.max(Math.min(Math.sqrt(area / n) * 0.75, Math.min(rx, ry, rz) * 0.85), Math.min(0.0006 * d, Math.min(rx, ry, rz)));
  const inner = opts.inner != null ? opts.inner : 0.35, kind = opts.kind != null ? opts.kind : KIND.TREE;
  const amb = opts.amb != null ? opts.amb : 0.62;
  const salt = opts.salt != null ? opts.salt : Math.floor(rng() * 1000);
  const clump = opts.clump != null ? opts.clump : 0.5;       // leaf-clump light and shadow, 0..1
  // A blob of only a few splats keeps them close enough to overlap (pulled in toward the centre), so
  // a far tree is one soft lump rather than three loose dots; with many splats this is 1.
  const rMin = Math.min(rx, ry, rz);
  const pull = n <= 4 ? clamp(1 - 0.6 * s / rMin, 0.45, 1) : 1;
  // A dark, opaque core (in place of the first surface splat, which still draws its random numbers
  // so everything placed after the blob from the same rng stays where it was), so the sky never
  // shows through between the surface splats at the sides of the frame, where the camera-side bias
  // leaves the flanks thinner.
  const core = n >= 24 && !(opts.opacity < 0.9) ? mul3(shade(c0, 0, 0.3, 0.6, amb, 0.6), 1 - inner * 0.6) : null;
  for (let i = 0; i < n; i++) {
    // random direction, biased toward the camera side and the top
    let ux = rng() * 2 - 1, uy = rng() * 2 - 1, uz = rng() * 2 - 1;
    const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
    if (uz < -0.3 && rng() < 0.7) uz = -uz;
    const rad0 = Math.pow(rng(), 0.35), rad = rad0 * pull;   // mostly near the surface
    let c = shade(c0, ux, uy, uz, amb, 0.6);
    // clumps: a few lobes of foliage catch the light, the gaps between them are in shade
    const cl = clump ? noise2(ux * 2.3 + 7, uy * 2.3 + uz * 1.7, salt) : 0.5;
    c = mul3(c, ((1 - inner) + inner * rad0) * (1 - clump * 0.45 + clump * 0.9 * cl));
    c = jitter(c, rng, 0.12);
    const ss = s * (0.6 + 0.7 * rng()) / Math.sqrt(pull);
    if (i === 0 && core) { out(x, y, -d, rx * 0.42, ry * 0.42, rz * 0.42, core[0], core[1], core[2], 1, 0, 0, 0, 1, kind); continue; }
    out(x + ux * rx * rad, y + uy * ry * rad, -(d - uz * rz * rad), ss, ss * 0.8, ss, c[0], c[1], c[2], opts.opacity || 0.95, 0, 0, 0, 1, kind);
    if (out.due()) yield;
  }
}

// Splats along a vertical (or tilted) stick: trunks, posts, masts, poles.
//   from (x, y, d) up `h` metres, radius `r`; opts: { color, n, lean: [dx, dd] per metre, kind, opacity }
export function* stick(ctx, out, x, y, d, h, r, opts = {}) {
  out = asOut(ctx, out);
  const c = opts.color || [0.22, 0.18, 0.14];
  const seg = Math.max(r * 2.2, opts.seg || h / Math.max(1, opts.n || Math.ceil(h / (r * 4))));
  const n = Math.max(1, Math.ceil(h / seg));
  const [lx, ld] = opts.lean || [0, 0];
  const kind = opts.kind != null ? opts.kind : KIND.TREE;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n * h;
    const k = opts.shadeTop ? 0.85 + 0.25 * (t / h) : 1;
    out(x + lx * t, y + t, -(d + ld * t), r, seg * 0.8, r, c[0] * k, c[1] * k, c[2] * k, opts.opacity || 1, 0, 0, 0, 1, kind);
    if (out.due()) yield;
  }
}

// Leaf masses. A crown drawn as blob()s (a few lumps, each of round splats a third of its own
// width) was an out-of-focus ball at 60 to 200 m: every splat showed to twice its scale, the lumps
// ran together, and nothing was dark enough to give the lit parts an edge. leafMass() draws one
// mass of foliage as a dark opaque core with small flat leaf strokes laid evenly over it (a
// spiral over the sphere, not random directions, so a mass of eight strokes is covered as well as
// one of eighty), each about half the size blob() would give it, wider than it is tall, lit from
// the sun's side and from above and dark underneath. The core shows between the strokes: that is
// the shade inside the tree. broadleaf(), conifer() and bush() are built from it.
// These draw exactly the random numbers blob() drew for the same count of splats, in the same
// order (leafDraw), and emit the same number of splats, so a caller that goes on to use the same
// rng, or budgets by count, finds everything after the tree where it was.
const LD = [0, 0, 0, 0, 0, 0];
function leafDraw(rng) {
  let ux = rng() * 2 - 1, uy = rng() * 2 - 1, uz = rng() * 2 - 1;
  const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
  if (uz < -0.3 && rng() < 0.7) uz = -uz;
  LD[0] = ux; LD[1] = uy; LD[2] = uz; LD[3] = rng(); LD[4] = rng(); LD[5] = rng();
}
// The number of pieces stick() makes of a trunk h tall and r thick asked for in n.
function stickCount(h, r, n) { const seg = Math.max(r * 2.2, h / Math.max(1, n)); return Math.max(1, Math.ceil(h / seg)); }
// One mass of m splats about (cx, cy, cd), radii rx, ry, rz. The first `reserve` splats are drawn
// from rng but not emitted: the caller spends them on something else (a shadow, a bough).
//   K: { X, Y, D, RX, RY, RZ, blend: the whole crown, for the share of the light that falls on the
//        crown as one form (its sunward masses lit, the others in its shade);
//        yMin (-1): how far under its middle the mass has leaves (a bush sits on the ground);
//        footY, footH: darken toward the ground from footY + footH down; cover; amb; sun }
function* leafMass(out, rng, cx, cy, cd, rx, ry, rz, m, col, kind, reserve, K) {
  const salt = Math.floor(rng() * 1000);
  const rMin = Math.min(rx, ry, rz);
  const core = m - reserve >= 4;
  const nl = Math.max(1, m - reserve - (core ? 1 : 0));
  const bl = K.blend || 0;
  const amb = K.amb != null ? K.amb : 0.56, sunK = K.sun != null ? K.sun : 0.85;
  // (never under about 0.0006 * d: the GPU dims splats much under a pixel)
  // (a mass of few strokes has them larger for its size, and its core less dark, so that it stays a lit
  // form and not a dark ball with specks on it)
  const few = 1 - smooth(8, 40, nl), ck = 0.36 + 0.16 * few;
  // (and none of them spent on the underside or the far side, which the core stands for)
  const yMin = Math.max(K.yMin != null ? K.yMin : -1, -1 + 0.55 * few), front = 0.7 + 0.3 * few;
  const s = Math.max(Math.min(Math.sqrt(rx * ry) * (K.cover || 1.1 + 0.45 * few) / Math.sqrt(nl), rMin * 0.62), Math.min(0.0006 * cd, rMin));
  let j = 0;
  for (let i = 0; i < m; i++) {
    leafDraw(rng);
    if (i < reserve) continue;
    if (i === reserve && core) {
      out(cx, cy - ry * 0.18, -cd, rx * 0.4, ry * 0.36, rz * 0.4, col[0] * ck * 0.92, col[1] * ck, col[2] * ck * 1.08, 1, 0, 0, 0, 1, kind);
      continue;
    }
    const yv = 1 - (1 - yMin) * (j + 0.5) / nl, rr = Math.sqrt(Math.max(0, 1 - yv * yv)), ph = j * 2.399963 + salt * 0.731;
    let dx = rr * Math.cos(ph) + 0.45 * LD[0], dy = yv + 0.3 * LD[1], dz = rr * Math.sin(ph) + 0.45 * LD[2];
    const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
    if (dz < -0.3) { const h = j * 0.6180339 + salt * 0.37; if (h - Math.floor(h) < front) dz = -dz; }   // most of the far side comes round to the window's
    if (dy < yMin) dy = yMin;
    const k = 0.8 + 0.45 * LD[5], sx = s * 1.3 * k, sy = s * 0.72 * k, sz = s * k, rad = 0.8 + 0.2 * LD[3];
    // set in by the stroke's own reach, so the mass keeps its size
    const px = cx + dx * Math.max(rx * 0.3, rx - sx * 0.7) * rad, py = cy + dy * Math.max(ry * 0.3, ry - sy * 0.7) * rad, pd = cd - dz * Math.max(rz * 0.3, rz - sz * 0.7) * rad;
    let nx = dx, ny = dy, nz = dz;
    if (bl) {
      nx += ((px - K.X) / K.RX - nx) * bl; ny += ((py - K.Y) / K.RY - ny) * bl; nz += ((K.D - pd) / K.RZ - nz) * bl;
      const ln = Math.hypot(nx, ny, nz) || 1; nx /= ln; ny /= ln; nz /= ln;
    }
    const lit = Math.max(0, nx * SUN[0] + ny * SUN[1] + nz * SUN[2]);
    const cl = noise2(dx * 2.3 + 7, dy * 2.3 + dz * 1.7, salt);
    let kk = (amb + sunK * lit) * (0.6 + 0.4 * smooth(-0.7, 0.2, dy)) * (0.86 + 0.28 * cl) * (1 + 0.12 * (LD[4] * 2 - 1));
    if (K.footH) kk *= 0.55 + 0.45 * smooth(K.footY, K.footY + K.footH, py);
    const w = lit - 0.4;                                  // lit leaves a little yellower, shaded ones bluer
    out(px, py, -pd, sx, sy, sz, col[0] * kk * (1 + 0.14 * w), col[1] * kk * (1 + 0.07 * w), col[2] * kk * (1 - 0.16 * w), 1, 0, 0, 0, 1, kind);
    j++;
    if (out.due()) yield;
  }
}
// The shade on the ground under a tree: one dark splat, to the east of the foot and a little behind
// it (the sun stands to the west, on the window's side). Thick enough to show edge-on from the
// window, which at 100 m sees the ground at a degree and a half. Never moves on the beat.
const TREE_SHADE = [0.05, 0.065, 0.045];
function treeShade(ctx, out, x, gy, d, w, kind, slope) {
  const sx = x + w * 0.1, sd = d + w * 0.06;
  let q = Q_ID, y = gy;
  if (slope) { y = groundY(ctx, sx, sd); const nn = groundNormal(ctx, sx, sd, Math.max(0.5, w * 0.3), y); q = quatUpTo(nn[0], nn[1], nn[2]); }
  out(sx, y + 0.06, -sd, w * 0.42, Math.max(0.05, 0.0011 * d), w * 0.26, TREE_SHADE[0], TREE_SHADE[1], TREE_SHADE[2], 0.6, q[0], q[1], q[2], q[3], kind === KIND.TREE ? KIND.GROUND : kind, MOVE.STILL);
}

// A broadleaf tree (oak, ash, beech): a trunk that forks into boughs, and a crown of several leaf
// masses round a dark middle, the back ones standing a little higher than the front ones and the
// ones at the sides lower, with the tree's shade on the ground (from 40 splats up).
//   opts: { height (m, default 12), crown (width, default 0.75*height), color, n (total splats), rng, kind, squash, trunk (colour), y }
// Under 8 splats it is the single blob() it always was.
export function* broadleaf(ctx, out, x, d, opts = {}) {
  out = asOut(ctx, out);
  const rng = opts.rng || ctx.rng;
  const H = opts.height || 12, W = Math.min(opts.crown || H * 0.75, H * 1.1);   // a crown never wider than the tree is tall
  const y0 = opts.y != null ? opts.y : groundY(ctx, x, d) - 0.2;
  const n = Math.max(4, Math.round(opts.n || treeSplats(out, d, W)));
  const color = opts.color || ctx.palette.foliage || [0.2, 0.32, 0.14];
  const kind = opts.kind != null ? opts.kind : KIND.TREE;
  const sq = opts.squash || 0.85;
  const cy = y0 + H - W * 0.5 * sq;
  if (n < 8) {
    rng();
    const ly = cy + (rng() - 0.3) * W * 0.18;
    yield* blob(ctx, out, x, ly, d, W * 0.5, W * 0.5 * sq, W * 0.5, { n, color: jitter(color, rng, 0.1), rng, kind, inner: 0.4 });
    return;
  }
  const trunkH = H - W * 0.55;
  const trunkR = Math.max(0.12, H * 0.022, 0.0005 * d);   // never thinner than the GPU can draw at this distance
  // (as many pieces as stick() made of it: enough that none is longer than 0.6 of the crown's width,
  // so the soft end of the top one stays inside the leaves)
  const hasTrunk = n >= 12;
  const tN = hasTrunk ? stickCount(trunkH, trunkR, Math.max(1, Math.round(n * 0.05), Math.ceil(trunkH / Math.max(0.5, 0.6 * W)))) : 0;
  const tc = opts.trunk || [0.2, 0.17, 0.13];
  const lumps = n < 20 ? 1 : 3 + Math.floor(rng() * 3);
  const nB = lumps > 1 && tN >= 5 ? (tN >= 8 ? 3 : 2) : 0, nV = tN - nB;
  // the trunk: wider at the foot, lit there and in the crown's shade higher up
  const topV = nB ? trunkH * 0.8 : trunkH, seg = nV ? topV / nV : 0;
  for (let i = 0; i < nV; i++) {
    const t = (i + 0.5) / nV, r = trunkR * (1.3 - 0.45 * t + (i === 0 && nV > 1 ? 0.3 : 0)), k = 1.25 - 0.5 * t;
    out(x, y0 + t * topV, -d, r, seg * 0.72, r, tc[0] * k, tc[1] * k, tc[2] * k, 1, 0, 0, 0, 1, kind);
  }
  const leafN = n - (hasTrunk ? Math.max(1, Math.round(n * 0.05)) : 0);
  const m = Math.max(1, Math.round(leafN / lumps));
  const shade1 = n >= 40 ? 1 : 0, mid = lumps > 1 && m - shade1 >= 6 ? 1 : 0;
  const K = { X: x, Y: cy, D: d, RX: W * 0.68, RY: W * 0.6 * sq, RZ: W * 0.55, blend: lumps > 1 ? 0.45 : 0 };
  const bx = [0, 0, 0], by = [0, 0, 0], bd = [0, 0, 0];
  for (let i = 0; i < lumps; i++) {
    const a = (i / lumps) * Math.PI * 2 + rng(), u = rng();
    const lr = W * (lumps === 1 ? 0.62 : 0.33 + 0.08 * rng());
    const col = jitter(color, rng, 0.1);
    const ca = Math.cos(a), sa = Math.sin(a), off = lumps === 1 ? 0 : W * 0.3;
    const lx = x + ca * off, lz = d + sa * off * 0.6;
    const ly = lumps === 1 ? cy + (u - 0.1) * W * 0.18 : cy + W * (0.1 + 0.09 * sa - 0.07 * Math.abs(ca) + (u - 0.4) * 0.18) * (sq / 0.85);
    if (i === 0) {
      if (shade1) treeShade(ctx, out, x, y0 + 0.2, d, W, kind, opts.y == null);
      // the dark middle of the crown, behind and between the masses
      if (mid) out(x, cy - W * 0.08, -d, W * 0.26, W * 0.2 * sq, W * 0.22, color[0] * 0.3, color[1] * 0.34, color[2] * 0.38, 1, 0, 0, 0, 1, kind);
    }
    // boughs go to masses about a third of the way round from each other
    for (let b = 0; b < nB; b++) if (i === Math.floor((b * lumps) / nB)) { bx[b] = lx; by[b] = ly - lr * sq * 0.35; bd[b] = lz; }
    yield* leafMass(out, rng, lx, ly, lz, lr, lr * sq * (lumps === 1 ? 1.1 : 1), lr, m, col, kind, i === 0 ? shade1 + mid : 0, K);
  }
  for (let b = 0; b < nB; b++) {
    const fy = y0 + trunkH * 0.74;
    strut(out, x, fy, -d, x + (bx[b] - x) * 0.9, Math.max(fy + 0.2, by[b]), -bd[b], trunkR * 0.62, [tc[0] * 0.8, tc[1] * 0.8, tc[2] * 0.8], 1, 1, kind);
  }
}

// A conifer (spruce, fir): tiers that narrow to a point, each a skirt of drooping strokes that is
// widest at its foot and dark where it goes in under the skirt above, lit from the sun's side, on
// a short bare trunk (from 16 splats up), with its shade on the ground (from 40).
//   opts: { height, width, color, n, rng, kind, y }
// Under 8 splats it is the blob()s it always was.
export function* conifer(ctx, out, x, d, opts = {}) {
  out = asOut(ctx, out);
  const rng = opts.rng || ctx.rng;
  const H = opts.height || 14, W = opts.width || H * 0.32;
  const y0 = opts.y != null ? opts.y : groundY(ctx, x, d) - 0.2;
  const n = Math.max(4, Math.round(opts.n || treeSplats(out, d, W * 1.4)));
  const color = opts.color || [0.1, 0.2, 0.13];
  const kind = opts.kind != null ? opts.kind : KIND.TREE;
  const tiers = clamp(Math.round(n / 12), 1, 7);
  if (n < 8) {
    for (let t = 0; t < tiers; t++) {
      const f = (t + 0.5) / tiers;                     // 0 bottom .. 1 top
      const ty = y0 + H * (0.15 + 0.8 * f);
      const tw = W * (1 - f * 0.85) * 0.5;
      yield* blob(ctx, out, x, ty, d, tw, H / tiers * 0.55, tw, { n: Math.round(n / tiers), color: mul3(color, 0.9 + 0.25 * f), rng, kind, inner: 0.45, amb: 0.55 });
    }
    return;
  }
  const m = Math.max(1, Math.round(n / tiers));
  const yb = y0 + H * 0.13, span = (y0 + H - yb) / tiers;
  for (let t = 0; t < tiers; t++) {
    const last = t === tiers - 1, f = (t + 0.5) / tiers;
    const col = mul3(color, 0.9 + 0.25 * f);
    const salt = Math.floor(rng() * 1000);
    const yA = yb + span * t, yB = last ? y0 + H : yA + span * 1.3;
    const wA = 0.56 * W * (1 - 0.8 * t / tiers), wB = last ? 0.03 * W : 0.56 * W * (1 - 0.8 * (t + 1) / tiers) * 0.5;
    const trunk = t === 0 && n >= 16 ? 1 : 0, shade1 = t === 0 && n >= 40 ? 1 : 0, reserve = trunk + shade1;
    const core = m - reserve >= 4, nl = Math.max(1, m - reserve - (core ? 1 : 0));
    const s = Math.max(Math.min(Math.sqrt((Math.PI * 0.5 * (wA + wB) * (yB - yA)) / nl) * 0.6, wA * 0.6), Math.min(0.0006 * d, wA));
    let j = 0;
    for (let i = 0; i < m; i++) {
      leafDraw(rng);
      if (i < reserve) {
        if (i === 0 && trunk) { const r = Math.max(0.1, H * 0.016, 0.0005 * d); out(x, y0 + H * 0.12, -d, r, H * 0.11, r, 0.15, 0.12, 0.1, 1, 0, 0, 0, 1, kind); }
        else treeShade(ctx, out, x, y0 + 0.2, d, W * 1.3, kind, opts.y == null);
        continue;
      }
      if (i === reserve && core) {
        out(x, (yA + yB) / 2 - (yB - yA) * 0.08, -d, (wA + wB) * 0.3, (yB - yA) * 0.34, (wA + wB) * 0.3, col[0] * 0.36, col[1] * 0.4, col[2] * 0.44, 1, 0, 0, 0, 1, kind);
        continue;
      }
      const v = clamp((j + 0.5 + 0.4 * LD[1]) / nl, 0, 1), hsh = j * 0.6180339 + salt * 0.37;
      let ph = j * 2.399963 + salt * 0.731 + 0.3 * LD[0];
      let cp = Math.cos(ph);
      const sp = Math.sin(ph);
      if (cp < -0.3 && hsh - Math.floor(hsh) < 0.7) cp = -cp;
      const k = 0.8 + 0.45 * LD[5], sx = s * 1.35 * k, sy = s * 0.6 * k;
      const R = Math.max(0, lerp(wA, wB, v) - sx * 0.6) * (0.85 + 0.15 * LD[3]);
      const lit = Math.max(0, sp * 0.82 * SUN[0] + 0.45 * SUN[1] + cp * 0.82 * SUN[2]);
      // lit along the skirt, dark where it goes in under the tier above
      const kk = (0.4 + 0.8 * lit) * (last ? 1.05 : 1.12 - 0.55 * smooth(0.5, 1, v)) * (1 + 0.12 * (LD[4] * 2 - 1));
      const qz = Math.sin(-sp * 0.24), qw = Math.cos(-sp * 0.24);          // the stroke droops outward
      out(x + sp * R, lerp(yA, yB, v), -(d - cp * R), sx, sy, s * k, col[0] * kk, col[1] * kk, col[2] * kk, 1, 0, 0, qz, qw, kind);
      j++;
      if (out.due()) yield;
    }
  }
}

// A low bush or bramble clump sitting on the ground: one leaf mass, dark at the foot.
//   opts: { color, n, rng, kind }
export function* bush(ctx, out, x, d, w, h, opts = {}) {
  out = asOut(ctx, out);
  const g = groundY(ctx, x, d), y = g + h * 0.3;
  const n = opts.n || Math.max(3, Math.round(treeSplats(out, d, w) * 0.6));
  const color = opts.color || ctx.palette.scrub || [0.2, 0.28, 0.12], kind = opts.kind != null ? opts.kind : KIND.HEDGE;
  const m = Math.max(1, Math.round(n || 30));
  if (m < 6) { yield* blob(ctx, out, x, y, d, w / 2, h * 0.7, w / 2 * 0.7, { n, color, rng: opts.rng, kind, inner: 0.4 }); return; }
  yield* leafMass(out, opts.rng || ctx.rng, x, y, d, w / 2, h * 0.7, w / 2 * 0.7, m, color, kind, 0, { yMin: -0.35, footY: g, footH: h * 0.45 });
}

// How many splats a crown of width w at distance d deserves at this budget.
export function treeSplats(out, d, w) {
  const r = detail(out, d, 1.6);
  return clamp(Math.round((w * w * 1.6) / (r * r * 2.2)), 3, 1200 * out.density);
}

// A hedge or tree line following a path on the ground.
//   path(t) -> [x, d] (chunk-local x) for t in 0..1; len = length in metres.
//   opts: { height, width, color, n, rng, gaps (0..1), trees (per 100 m), treeColor, kind, wobbleSalt }
// Height and gaps vary along the WORLD position, so a hedge cut by a chunk border matches up.
export function* hedge(ctx, out, path, len, opts = {}) {
  out = asOut(ctx, out);
  const rng = opts.rng || ctx.rng;
  const H = opts.height || 2.2, Wd = opts.width || 1.8;
  const color = opts.color || ctx.palette.hedge || [0.15, 0.24, 0.1];
  const [pa, pb] = [path(0), path(1)];
  const d0 = path(0.5)[1];
  const r = Math.max(opts.minR || 0.15, detail(out, d0, 1.5));
  // Far away a hedge is thinner than one detail splat: keep splats no taller than the hedge and
  // stretch them along it instead (area preserved), so it stays a line rather than a band.
  const ry = Math.min(r, H * 0.42);
  const rx = Math.min(r * r / ry, r * 3);
  const yawA = Math.atan2(pb[1] - pa[1], pb[0] - pa[0]);     // direction of the path in x-z
  const qh = quatYaw(yawA);
  const n = Math.max(2, Math.round(opts.n || (len * H * 1.4) / (rx * ry * 2.4)));
  const ws = worldSeed(ctx), salt = opts.wobbleSalt || 0;
  const gaps = opts.gaps || 0, bayLen = Math.max(2.6, rx * 3);
  for (let i = 0; i < n; i++) {
    const t = (i + rng()) / n;
    const [x, d] = path(t);
    const wx = ctx.x0 + x;
    const hv = noise1(wx / 9, ws + salt) * 0.6 + noise1(wx / 37, ws + salt + 1) * 0.6;   // 0..1.2
    if (gaps && noise1(wx / 23, ws + salt + 2) < gaps * 0.6) { rng(); rng(); rng(); continue; }
    const h = H * (0.55 + 0.6 * hv);
    const v = Math.pow(rng(), 0.8);                 // a little denser toward the top, solid to the ground
    const yb = groundY(ctx, x, d);
    const dd = d + (rng() - 0.5) * Wd;
    const ny = v, nz = 0.6 * (1 - v);
    let c = shade(color, 0, ny, nz, 0.52, 0.55);
    // A hedge is a row of bushes: lighter and darker bays along it (a few metres each, or three
    // splats where those are longer), a lit top course, and a dark foot whose splats run together
    // into a line where it meets the ground. (It was one even tone from end to end.)
    const bay = noise1(wx / bayLen, ws + salt + 5), top = v > 0.82, low = v < 0.2;
    c = jitter(mul3(c, (0.75 + 0.3 * v) * (0.78 + 0.44 * bay) * (low ? 0.7 : top ? 1.12 : 1)), rng, 0.15);
    if (top) { c[0] *= 1.06; c[2] *= 0.9; }
    const k = 0.8 + 0.5 * rng();
    out(x + (rng() - 0.5) * r, yb + Math.max(h * v, ry * 0.6), -dd, rx * k * (low ? 1.45 : 1), ry * k * 0.9, Math.min(rx, Wd) * k, c[0], c[1], c[2], 0.95, qh[0], qh[1], qh[2], qh[3], opts.kind != null ? opts.kind : KIND.HEDGE);
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// Buildings
// ---------------------------------------------------------------------------------------------

// Fill one flat rectangle of a building with splats on a jittered grid.
// Corner at local (u0, v0) of a face, basis vectors given in world metres.
function* face(out, o, ux, uy, uz, vx, vy, vz, U, V, s, colorAt, q, kind, rng) {
  const nu = Math.max(1, Math.round(U / (s * 1.6))), nv = Math.max(1, Math.round(V / (s * 1.6)));
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = (i + 0.5 + (rng() - 0.5) * 0.3) / nu, b = (j + 0.5 + (rng() - 0.5) * 0.3) / nv;
      const c = colorAt(a, b);
      if (!c) continue;
      const px = o[0] + ux * a * U + vx * b * V, py = o[1] + uy * a * U + vy * b * V, pz = o[2] + uz * a * U + vz * b * V;
      out.q(px, py, pz, (U / nu) * 0.62, (V / nv) * 0.62, s * 0.12, c, 1, q, kind);
      if (out.due()) yield;
    }
  }
}

// A box building with a pitched roof, front facing the track (rotated by yaw).
//   x, d: centre of the footprint. opts: {
//     w (along track), depth, h (eaves height), roofH, wall, roof, yaw, windows (true/false),
//     windowColor, door (false for none, or a colour; a house with windows has one), chimney, rng,
//     s (splat size), y (base height, default: lowest ground),
//     lit (after dark: true, or the share of windows with a light on, 0..1; default off),
//     litColor (default a warm [1, 0.8, 0.42]) }
// The walls darken to a foot at the ground and under the eaves, the roof at its eaves and ridge.
// `lit` adds one warm light (KIND.LIGHT, which the time-of-day tint leaves alone) just proud of each
// chosen window of the front wall, and of the gable window that faces the line on a house turned
// end-on: without it a house is black at night, its panes being natural colours. Which windows are
// lit comes from the house's place, not from rng, and the lights are extra splats (about 0.55 of
// rows x cols). Lights never hop or swell with a grove, so give a lit house MOVE.STILL (as downs
// does), not a grove group; and do not also draw your own lights over it.
export function* house(ctx, out, x, d, opts = {}) {
  out = asOut(ctx, out);
  const rng = opts.rng || ctx.rng;
  const w = opts.w || 9, dep = opts.depth || 6, h = opts.h || 5.5, rh = opts.roofH != null ? opts.roofH : dep * 0.45;
  const yaw = opts.yaw || 0;
  const wall = opts.wall || [0.55, 0.36, 0.26], roof = opts.roof || [0.3, 0.2, 0.17];
  const s = opts.s || Math.max(0.12, detail(out, d, 1.1));
  const kind = opts.kind != null ? opts.kind : KIND.BUILDING;
  let base = opts.y;
  if (base == null) {
    base = Infinity;
    for (const [cx, cd] of [[-w / 2, -dep / 2], [w / 2, -dep / 2], [-w / 2, dep / 2], [w / 2, dep / 2]]) {
      const [rx, rz] = rotY(cx, cd, yaw);
      base = Math.min(base, groundY(ctx, x + rx, d - rz));
    }
    base -= 0.4;
  }
  const hh = h + 0.4;
  const q = quatYaw(yaw);
  // local frame: u along the front (x), n toward the camera (+z), up = y
  const [ex, ez] = rotY(1, 0, yaw);       // along front
  const [fx, fz] = rotY(0, 1, yaw);       // outward from the front (toward camera when yaw = 0)
  const P = (lx, ly, lz) => [x + ex * lx + fx * lz, base + ly, -d + ez * lx + fz * lz];
  const win = opts.windowColor || [0.12, 0.13, 0.15];
  // a number of the house's own (from its place: the same in every chunk that draws it), for the
  // things that vary from house to house and from window to window without touching rng
  const hseed = hashInts(Math.round((ctx.x0 + x) * 8), Math.round(d * 8), 7717);
  const hv = (i, j, k) => hashInts(hseed, i, j, k) / 4294967296;
  const lancets = !!opts.lancets;                           // (church(): tall pointed windows in bays)
  const hasWin = opts.windows !== false || lancets;
  // The three faces a passing train sees get clearly different tones, so both corners read in
  // motion: first the front with the approach-side (west, -x) end, then the front with the far
  // (east, +x) end. Plain sun shading made the west end almost the same tone as the front, and the
  // building then looked like a flat card until the train had passed it.
  const wallF = mul3(wall, 0.8);
  const wallS = mul3(wall, 0.98);     // west end: in full sun
  const wallS2 = mul3(wall, 0.56);    // east end: in shade
  const rows = lancets ? 1 : Math.max(1, Math.floor(h / 2.7));
  const cols = lancets ? Math.max(2, Math.floor(w / 3.3)) : Math.max(1, Math.floor(w / 2.6));
  // the door: in the middle of the front, in place of the ground-floor window there if there is one
  const door = hasWin && !lancets && opts.door !== false;
  const doorHalf = 0.55 / w, doorCol = cols % 2 ? (cols - 1) / 2 : -1;
  let wc = 0, wr = 0;                                       // the window windowAt() last found
  const windowAt = (a, b) => {
    if (!hasWin) return false;
    const yy = b * hh - 0.4;
    if (lancets) {
      const fxx = a * cols, ix = Math.abs(fxx - Math.floor(fxx) - 0.5), t = yy / h;
      wc = Math.floor(fxx); wr = 0;
      return t > 0.3 && t < 0.8 && ix < 0.12 * (1 - smooth(0.66, 0.82, t));
    }
    if (yy < 0.6) return false;
    const fy = (yy - 0.6) / (h - 0.6) * rows, fxx = a * cols;
    const ix = fxx - Math.floor(fxx), iy = fy - Math.floor(fy);
    wc = Math.floor(fxx); wr = Math.floor(fy);
    if (door && wr === 0 && wc === doorCol) return false;
    return ix > 0.32 && ix < 0.68 && iy > 0.3 && iy < 0.75;
  };
  const doorH = Math.min(2.1, h * 0.62);
  const doorAt = (a, b) => door && Math.abs(a - 0.5) < doorHalf && b * hh - 0.4 < doorH;
  const dh = hv(1, 2, 3);
  const doorC = Array.isArray(opts.door) ? opts.door : dh < 0.3 ? [0.1, 0.14, 0.11] : dh < 0.5 ? [0.22, 0.1, 0.08] : dh < 0.65 ? [0.1, 0.12, 0.17] : [0.15, 0.1, 0.07];   // old paint: dark green, oxblood, navy, or bare wood
  // a pane: some a little lighter than others (a curtain, the sky in the glass)
  const pane = (f) => mul3(win, 0.72 + 0.75 * hv(wc, wr, f));
  // the foot of a wall: damp, and in the shade of whatever grows against it
  const foot = (b, H2) => (b * H2 - 0.4 < 0.45 ? 0.72 : 1);
  const wj = jitter([1, 1, 1], rng, 0.05)[0];
  // front wall
  // (the top of the front wall is darkened: the shadow under the eaves)
  yield* face(out, P(-w / 2, 0, dep / 2), ex, 0, ez, 0, 1, 0, w, hh, s, (a, b) => (windowAt(a, b) ? pane(0) : doorAt(a, b) ? doorC : mul3(wallF, wj * (0.95 + 0.1 * b) * (b > 0.9 ? 0.72 : 1) * foot(b, hh))), q, kind, rng);
  // gable ends (sides), with the triangle up to the ridge
  const side = (sgn, col) => {
    const qs = quatMul(q, quatYaw(Math.PI / 2));
    return face(out, P(sgn * w / 2, 0, dep / 2), -fx, 0, -fz, 0, 1, 0, dep, hh + rh, s, (a, b) => {
      const yy = b * (hh + rh);
      if (yy > hh && Math.abs(a - 0.5) * 2 > 1 - (yy - hh) / rh) return null;   // outside the gable triangle
      // one small window high in the gable of a house, so the end wall reads as a wall
      if (opts.windows !== false && dep >= 5 && Math.abs(a - 0.5) < 0.09 && yy > hh * 0.62 && yy < hh * 0.86) return win;
      return mul3(col, wj * (0.92 + 0.12 * b) * foot(b, hh + rh));
    }, qs, kind, rng);
  };
  yield* side(-1, wallS);
  yield* side(1, wallS2);
  // A building turned away from the track shows its back to a train coming from one side. Without a
  // back wall and back roof slope you would look into an open box until the train had passed it.
  const turned = Math.cos(yaw) < 0.78;
  if (turned) {
    const wallB = mul3(wall, 0.68);
    yield* face(out, P(-w / 2, 0, -dep / 2), ex, 0, ez, 0, 1, 0, w, hh, s, (a, b) => (windowAt(a, b) ? pane(1) : mul3(wallB, wj * (0.95 + 0.1 * b) * (b > 0.9 ? 0.72 : 1) * foot(b, hh))), q, kind, rng);
  }
  // roof: the front pitch, plus a strip of the back pitch showing above the ridge from below
  const pitch = Math.atan2(rh, dep / 2);
  const slopeLen = Math.hypot(rh, dep / 2) + 0.3;
  const qr = quatMul(q, quatPitch(-(Math.PI / 2 - pitch)));
  const roofF = shade(roof, 0, Math.cos(pitch), Math.sin(pitch), 0.6, 0.5);
  const ov = 0.3;   // eaves overhang
  // a roof is not one tone: a dark line along the eaves and another along the ridge, a little
  // lighter toward the ridge (more of the sky in it), and weathered in patches
  const rsalt = hseed % 9973;
  const roofTone = (a, b) => (b * slopeLen < 0.5 ? 0.76 : (1 - b) * slopeLen < 0.45 ? 0.82 : 0.93 + 0.12 * b) * (0.93 + 0.14 * noise2(a * (w + 0.6) / 2.4, b * slopeLen / 1.3, rsalt));
  yield* face(out, P(-w / 2 - ov, hh - 0.1, dep / 2 + 0.25), ex, 0, ez, -fx * Math.cos(pitch), Math.sin(pitch), -fz * Math.cos(pitch), w + 2 * ov, slopeLen, s,
    (a, b) => mul3(jitter(roofF, rng, 0.07), roofTone(a, b)), qr, kind, rng);
  if (turned) {
    const qrB = quatMul(q, quatPitch(Math.PI / 2 - pitch));
    const roofB = mul3(roof, 0.82);
    yield* face(out, P(-w / 2 - ov, hh - 0.1, -dep / 2 - 0.25), ex, 0, ez, fx * Math.cos(pitch), Math.sin(pitch), fz * Math.cos(pitch), w + 2 * ov, slopeLen, s,
      (a, b) => mul3(jitter(roofB, rng, 0.07), roofTone(a, b)), qrB, kind, rng);
  }
  if (opts.chimney !== false && w > 6 && rng() < 0.8) {
    const cxl = (rng() < 0.5 ? -1 : 1) * (w / 2 - 0.8);
    const col = shade(opts.chimneyColor || wall, 0, 0.3, 1, 0.6, 0.5);
    // a stack of three courses standing a metre clear of the ridge, sooty toward the top, and a pot
    // (it was four round splats as wide as the house's own splats, which far off is a ball on the roof)
    const [px, py, pz] = P(cxl, hh + Math.max(rh * 0.6, rh - 0.55), 0);
    const cs = clamp(s * 0.7, 0.26, 0.55);
    for (let k = 0; k < 3; k++) { const t = 1 - 0.09 * k; out(px, py + k * 0.5, pz, cs, 0.31, cs * 0.8, col[0] * t, col[1] * t, col[2] * t, 1, q[0], q[1], q[2], q[3], kind); }
    out(px, py + 1.42, pz, cs * 0.55, 0.2, cs * 0.5, 0.4, 0.23, 0.16, 1, q[0], q[1], q[2], q[3], kind);
  }
  // lights in the windows (see `lit` above)
  const litK = opts.lit === true ? 0.55 : opts.lit > 0 ? Math.min(1, opts.lit) : 0;
  if (litK && hasWin) {
    const lc = opts.litColor || [1, 0.8, 0.42], cyw = Math.cos(yaw);
    const one = (lx, ly, lz, sx, sy, qq, i, j) => {
      const k = 0.75 + 0.25 * hv(i, j, 11), [px, py, pz] = P(lx, ly + 0.4, lz);
      out(px, py, pz, Math.max(sx, 0.0011 * d), Math.max(sy, 0.0011 * d), 0.05, Math.max(lc[0], 0.98), lc[1] * k, lc[2] * k, 1, qq[0], qq[1], qq[2], qq[3], KIND.LIGHT);
    };
    if (cyw >= 0.5) {
      for (let ri = 0; ri < rows; ri++) for (let ci = 0; ci < cols; ci++) {
        if (hv(ci, ri, 9) > litK || (door && ri === 0 && ci === doorCol)) continue;
        if (lancets) one(-w / 2 + ((ci + 0.5) / cols) * w, 0.54 * h, dep / 2 + 0.1, 0.07 * (w / cols), 0.15 * h, q, ci, ri);
        else one(-w / 2 + ((ci + 0.5) / cols) * w, 0.6 + ((ri + 0.525) / rows) * (h - 0.6), dep / 2 + 0.1, 0.12 * (w / cols), 0.13 * ((h - 0.6) / rows), q, ci, ri);
      }
    } else if (opts.windows !== false && dep >= 5 && Math.abs(Math.sin(yaw)) > 0.5 && hv(0, 0, 13) < Math.max(litK, 0.7)) {
      // gable-on to the line: the one window high in the end wall that faces it
      const sgn = Math.sin(yaw) > 0 ? -1 : 1;
      one(sgn * (w / 2 + 0.1), hh * 0.74 - 0.4, 0, 0.07 * dep, 0.1 * hh, quatMul(q, quatYaw(Math.PI / 2)), 0, 0);
    }
  }
}

const ONE = [1, 1, 1];
// A square tower (church, castle, folly). opts: { w, h, color, rng, spire (height or 0), battlements, s, yaw }
export function* tower(ctx, out, x, d, opts = {}) {
  out = asOut(ctx, out);
  const rng = opts.rng || ctx.rng;
  const w = opts.w || 5, h = opts.h || 18, col = opts.color || [0.56, 0.53, 0.46];
  const s = opts.s || Math.max(0.12, detail(out, d, 1.1));
  const kind = opts.kind != null ? opts.kind : KIND.BUILDING;
  const base = (opts.y != null ? opts.y : groundY(ctx, x, d)) - 0.4;
  const yaw = opts.yaw || 0, q = quatYaw(yaw);
  const [ex, ez] = rotY(1, 0, yaw), [fx, fz] = rotY(0, 1, yaw);
  const P = (lx, ly, lz) => [x + ex * lx + fx * lz, base + ly, -d + ez * lx + fz * lz];
  // as for house(): three clearly different tones, so both corners read from a passing train
  const front = mul3(col, 0.8), sideL = mul3(col, 0.98), sideR = mul3(col, 0.56);
  // (the old pair of slits: where one was, the front face still draws no random number, so that
  // whatever the caller takes from the same rng afterwards is what it was)
  const slit = (a, b) => Math.abs(a - 0.5) < 0.08 && ((b > 0.62 && b < 0.72) || (b > 0.82 && b < 0.9));
  // a belfry opening high in each face, a slit below it; the wall darkens to
  // its foot and under the parapet, with a string course between the stages
  const DARK = [0.09, 0.09, 0.1];
  const hole = (a, b) => {
    const u = Math.abs(a - 0.5) * w, y = b * h;
    return (y > h * 0.71 && y < h * 0.87 && u < Math.min(0.7, w * 0.14)) || (y > h * 0.42 && y < h * 0.52 && u < 0.2);
  };
  const tone = (a, b) => (b * h < 0.9 ? 0.74 : b > 0.965 ? 0.8 : Math.abs(b - 0.62) < 0.012 ? 0.8 : 0.94 + 0.1 * b);
  const wallAt = (c, a, b, j) => (hole(a, b) ? DARK : [c[0] * j * tone(a, b), c[1] * j * tone(a, b), c[2] * j * tone(a, b)]);
  yield* face(out, P(-w / 2, 0, w / 2), ex, 0, ez, 0, 1, 0, w, h, s, (a, b) => wallAt(front, a, b, slit(a, b) ? 1 : jitter(ONE, rng, 0.05)[0]), q, kind, rng);
  const qs = quatMul(q, quatYaw(Math.PI / 2));
  yield* face(out, P(-w / 2, 0, w / 2), -fx, 0, -fz, 0, 1, 0, w, h, s, (a, b) => wallAt(sideL, a, b, jitter(ONE, rng, 0.05)[0]), qs, kind, rng);
  yield* face(out, P(w / 2, 0, w / 2), -fx, 0, -fz, 0, 1, 0, w, h, s, (a, b) => wallAt(sideR, a, b, jitter(ONE, rng, 0.05)[0]), qs, kind, rng);
  if (opts.battlements !== false && !opts.spire) {
    for (let i = 0; i < 4; i++) {
      // (set down onto the wall head, so the merlons are teeth on its edge and not four puffs over it)
      const [px, py, pz] = P(-w / 2 + (i + 0.5) * w / 4, h + 0.18, w / 2 - 0.1);
      out(px, py, pz, w / 11, 0.34, 0.16, front[0], front[1], front[2], 1, q[0], q[1], q[2], q[3], kind);
    }
  }
  if (opts.spire) {
    const sh = opts.spire, sc = opts.spireColor || [0.36, 0.37, 0.39];
    // Rings of splats laid round the cone, each turned along its ring and overlapping its
    // neighbours, three quarters of the way round so the flanks are there when the train sees the
    // spire from the side (random splats on the front half left it speckled, and open at the sides).
    const n = Math.max(6, Math.round(sh / (s * 1.5)) * 3);
    const rows = clamp(Math.round(sh / (s * 1.5)), 2, Math.floor(n / 3));
    const per = Math.floor(n / rows);
    for (let i = 0; i < n; i++) {
      const j0 = rng(), j1 = rng();                  // two draws a splat, as before, so what follows from rng stays put
      const row = Math.min(rows - 1, Math.floor(i / per)), k = i - row * per, m = row === rows - 1 ? n - row * per : per;
      const f = (row + 0.3 + 0.4 * j0) / rows, R = (w / 2) * (1 - f) * 0.95;
      const a = ((k + 0.5) / m - 0.5) * Math.PI * 1.55 + (j1 - 0.5) * 0.3 / m;
      const arc = (R * Math.PI * 1.55) / m;
      const sw = Math.min(Math.max(s * 0.6 * (1 - f * 0.6) + 0.04, arc * 0.62), R * 0.5 + 0.05);
      const r = Math.max(0, R - sw * 0.5);           // set in by the splat's own width, so the cone keeps its edge
      const [px, py, pz] = P(Math.sin(a) * r, h + f * sh, Math.cos(a) * r);
      const c = shade(sc, Math.sin(a), 0.4, Math.cos(a), 0.6, 0.5);
      const qa = quatMul(q, quatYaw(a));
      out(px, py, pz, sw, Math.max(s * 0.7, (sh / rows) * 0.62), s * 0.4, c[0], c[1], c[2], 1, qa[0], qa[1], qa[2], qa[3], kind);
      if (out.due()) yield;
    }
  }
}

// A village church: nave with a steep roof and tall pointed windows along it, and a west tower.
//   opts as house()/tower() plus { spire, lit (after dark: the nave's windows glow; see house()), litColor }
export function* church(ctx, out, x, d, opts = {}) {
  out = asOut(ctx, out);
  const rng = opts.rng || ctx.rng;
  const stone = opts.color || [0.56, 0.53, 0.46];
  const yaw = opts.yaw || 0;
  const [tx, tz] = rotY(-8.5, 0, yaw);
  yield* house(ctx, out, x + 2, d, { w: 14, depth: 7, h: 6.5, roofH: 4.5, wall: stone, roof: opts.roof || [0.32, 0.31, 0.32], windows: false, lancets: true, windowColor: [0.1, 0.11, 0.15], lit: opts.lit, litColor: opts.litColor || [1, 0.74, 0.4], chimney: false, rng, yaw, s: opts.s });
  yield* tower(ctx, out, x + tx, d - tz, { w: 5.2, h: opts.h || 17, color: mul3(stone, 0.97), rng, spire: opts.spire || 0, yaw, s: opts.s });
}

// ---------------------------------------------------------------------------------------------
// Railway furniture
// ---------------------------------------------------------------------------------------------

// One overhead-line mast: a steel post on a concrete base, with a short arm toward the track.
//   opts: { height (default 7.5), color, kind }
export function* mast(ctx, out, x, d, opts = {}) {
  out = asOut(ctx, out);
  const H = opts.height || 7.5;
  const col = opts.color || [0.42, 0.44, 0.45];
  const y0 = Math.min(groundY(ctx, x, d), 0.1) - 0.3;
  // concrete foundation
  out(x, y0 + 0.35, -d, 0.32, 0.25, 0.3, 0.5, 0.49, 0.46, 1, 0, 0, 0, 1, KIND.MAST);
  // the post as two flanges of an H section: the camera-facing one lit a little less
  const seg = 0.3;
  for (let t = 0.3; t < H; t += seg) {
    const k = 0.85 + 0.2 * (t / H);
    out(x, y0 + t, -d, 0.11, seg * 0.8, 0.07, col[0] * k, col[1] * k, col[2] * k, 1, 0, 0, 0, 1, KIND.MAST);
    out(x, y0 + t, -(d + 0.16), 0.11, seg * 0.8, 0.05, col[0] * k * 0.8, col[1] * k * 0.8, col[2] * k * 0.8, 1, 0, 0, 0, 1, KIND.MAST);
  }
  // the cantilever arm toward the track (mostly above the window), stopping short of 2.5 m
  const armY = y0 + H - 0.6;
  for (let dd = d - 0.2; dd > 2.6; dd -= 0.35) out(x, armY, -dd, 0.05, 0.05, 0.28, col[0] * 0.8, col[1] * 0.8, col[2] * 0.8, 1, 0, 0, 0, 1, KIND.MAST);
  // insulators where the field-side wires hang
  for (const wy of opts.wireYs || []) out(x, wy + 0.1, -(d + 0.25), 0.05, 0.14, 0.05, 0.55, 0.42, 0.3, 1, 0, 0, 0, 1, KIND.MAST);
  if (out.due()) yield;
}

// Wires hung between supports every `span` metres of WORLD x (phase 0 at world x = 0), so they meet
// up across chunks. Each wire: { d, y (at the supports), sag, r (radius), color }.
export function* wires(ctx, out, span, list, opts = {}) {
  out = asOut(ctx, out);
  const step = opts.step || 0.4;
  for (const w of list) {
    const r = w.r || 0.012, col = w.color || [0.18, 0.17, 0.16];
    for (let x = step / 2; x < ctx.length; x += step) {
      const wx = ctx.x0 + x;
      const u = wx / span - Math.floor(wx / span);
      const y = w.y - w.sag * 4 * u * (1 - u);
      const slope = -w.sag * 4 * (1 - 2 * u) / span;
      const q = quatRoll(Math.atan(slope));
      out(x, y, -w.d, step * 0.8, r, r, col[0], col[1], col[2], w.opacity || 1, q[0], q[1], q[2], q[3], KIND.WIRE);
      if (out.due()) yield;
    }
  }
}

// Overhead line equipment along the chunk: masts every `beat` metres of world x and the field-side
// wires between them. opts: { d (mast distance, default 4.0), wires: [{ y, sag, dz }], height }
export function* overheadLine(ctx, out, beat, opts = {}) {
  out = asOut(ctx, out);
  const d = opts.d || 4.0;
  const ws = opts.wires || [{ y: 4.55, sag: 0.45, dz: 0.25 }, { y: 4.0, sag: 0.3, dz: 0.25 }];
  const first = Math.ceil(ctx.x0 / beat), last = Math.floor((ctx.x0 + ctx.length) / beat);
  for (let k = first; k <= last; k++) yield* mast(ctx, out, k * beat - ctx.x0, d, { height: opts.height, wireYs: ws.map((w) => w.y) });
  yield* wires(ctx, out, beat, ws.map((w) => ({ d: d + (w.dz || 0), y: w.y, sag: w.sag, r: w.r || 0.013 })));
}

// A post-and-wire fence following the terrain at distance d: posts every `spacing` m of world x.
//   opts: { height, strands, postColor, wireColor, lean }
export function* fence(ctx, out, d, opts = {}) {
  out = asOut(ctx, out);
  const spacing = opts.spacing || 2.8, H = opts.height || 1.15, strands = opts.strands || 3;
  const pc = opts.postColor || [0.3, 0.25, 0.19], wc = opts.wireColor || [0.32, 0.32, 0.3];
  for (const { i, x } of cellsAround(ctx, spacing, 0)) {
    const h = worldHash(ctx, 41, i);
    const px = x + (h - 0.5) * 0.3, y0 = groundY(ctx, px, d);
    for (let t = 0.1; t < H; t += 0.22) {
      const k = 0.85 + 0.25 * (t / H);
      out(px, y0 + t, -d, 0.045, 0.16, 0.045, pc[0] * k, pc[1] * k, pc[2] * k, 1, 0, 0, 0, 1, KIND.FENCE);
    }
    if (out.due()) yield;
  }
  const step = 0.35 / Math.min(1, Math.sqrt(out.density));
  for (let s = 0; s < strands; s++) {
    const fy = 0.3 + (H - 0.35) * (s + 0.5) / strands;
    for (let x = step / 2; x < ctx.length; x += step) {
      const y = groundY(ctx, x, d) + fy;
      out(x, y, -d, step * 0.8, 0.008, 0.008, wc[0], wc[1], wc[2], 0.9, 0, 0, 0, 1, KIND.FENCE);
      if (out.due()) yield;
    }
  }
}

// A lamp: a bright core (ignores the time-of-day tint) and a soft halo, both tagged MOVE.CHASE so
// that rows of lamps chase at the music's tempo (pass opts.chase = false for a lamp that should not).
//   color should have a channel >= 0.97 to count as a light. opts: { size, halo (0..1), chase }
export function* lamp(ctx, out, x, y, d, color = [1, 0.85, 0.55], opts = {}) {
  out = asOut(ctx, out);
  const s = opts.size || 0.08, mv = opts.chase === false ? MOVE.NONE : MOVE.CHASE;
  out(x, y, -d, s, s, s, color[0], color[1], color[2], 1, 0, 0, 0, 1, KIND.LIGHT, mv);
  if (opts.halo !== 0) out(x, y, -(d + 0.05), s * 5, s * 5, s * 2, color[0], color[1], color[2], 0.18 * (opts.halo || 1), 0, 0, 0, 1, KIND.LIGHT, mv);
  if (out.due()) yield;
}

// ---------------------------------------------------------------------------------------------
// Stone
// ---------------------------------------------------------------------------------------------
// Rocks were drawn as blob()s: a few soft splats the size of the rock itself. A splat is a
// Gaussian whose scale is one standard deviation and which still shows at twice that, so such a
// rock had no edge at all, only a halo fading over half its own width: right for a sheep or a bush,
// wrong for stone (the owner: "confusingly fuzzy... rocks are, y'know, rocks").
// facetRock() draws a boulder as a small convex solid: a handful of flat facets (a top, sides,
// chamfered shoulders) cut from a squat block by planes. Each facet is tiled with flat splats lying
// in its plane, opaque, overlapping their neighbours, and each splat is set in from the facet's
// edges by its own reach (2 sigma), so nothing shows past the outline (as discFace in downs.js).
// Every facet takes one tone from its normal (lit top, mid sides, a dark east side and underside),
// so the edges between facets are where the tone changes abruptly. A dark opaque core keeps the
// creases between facets closed at every angle of a pass, and a dark seat on the ground sets it in.
// Splat size follows the distance (as everything else): close up a rock has a hundred or more
// splats, far off one or two per facet (each still sized to stay inside it), and when the rock is
// only a few pixels tall, three tight ellipsoids (a dark base, the body, a lit top).
// Random numbers come only from opts.rng (pass a world rng: a rock on a chunk border is drawn by
// both chunks). It always draws the same number of them for a given rock, whatever the budget.
//   x, y0, d   chunk-local x, the ground height at the rock (its base sits `sink` below it), distance
//   rx, ry, rz half-length along the line, height above y0, half-depth toward the camera
//   opts: { color, rng, kind (KIND.ROCK), move (motion class, default none), s (splat radius),
//     n (about the most splats, default 600; under 8 draws the three-ellipsoid pebble), sink (default 0.15 ry), sides (5..7), moss (0..1, on the tops),
//     mossColor, lichen (0..1, pale spots), cracks (0..2, default 1), seat (true: a dark contact
//     line on the ground), slab (0..1: flatter, more angular top), amb, sun (shading) }
// Returns the number of splats emitted (at most about n + 30); the caller yields on out.due().
const ROCK_SEAT = [0.045, 0.043, 0.038];
// The rotation taking local x to e and local y to n (e and n unit and at right angles).
function frameQuat(ex, ey, ez, nx, ny, nz) {
  const zx = ey * nz - ez * ny, zy = ez * nx - ex * nz, zz = ex * ny - ey * nx;   // e x n
  const m00 = ex, m11 = ny, m22 = zz, tr = m00 + m11 + m22;
  // columns: x -> e, y -> n, z -> e x n
  if (tr > 0) { const S = Math.sqrt(tr + 1) * 2; return [(nz - zy) / S, (zx - ez) / S, (ey - nx) / S, 0.25 * S]; }
  if (m00 > m11 && m00 > m22) { const S = Math.sqrt(1 + m00 - m11 - m22) * 2; return [0.25 * S, (nx + ey) / S, (zx + ez) / S, (nz - zy) / S]; }
  if (m11 > m22) { const S = Math.sqrt(1 + m11 - m00 - m22) * 2; return [(nx + ey) / S, 0.25 * S, (zy + nz) / S, (zx - ez) / S]; }
  const S = Math.sqrt(1 + m22 - m00 - m11) * 2; return [(zx + ez) / S, (zy + nz) / S, 0.25 * S, (ey - nx) / S];
}
export function facetRock(out, x, y0, d, rx, ry, rz, opts = {}) {
  const rng = opts.rng || (out.ctx && out.ctx.rng) || Math.random;
  const col0 = opts.color || [0.45, 0.44, 0.42];
  const kind = opts.kind != null ? opts.kind : KIND.ROCK, move = opts.move || 0;
  const sink = opts.sink != null ? opts.sink : 0.15 * ry;
  const hy = (ry + sink) / 2, cy = y0 - sink + hy;              // half height, centre height
  const slab = opts.slab || 0;
  // ---- the shape: planes n . p <= h around the centre (local x, y, z; z toward the camera) ----
  // every random number is drawn here, a fixed count of them, before anything depends on the budget
  const K = opts.sides || 5 + Math.floor(rng() * 3);
  const yaw = rng() * Math.PI * 2;
  const planes = [];
  const add = (ux, uy, uz, h) => {
    const lu = Math.hypot(ux, uy, uz);
    const mx = ux / lu / rx, my = uy / lu / hy, mz = uz / lu / rz, l = Math.hypot(mx, my, mz);
    planes.push([mx / l, my / l, mz / l, h / l]);
  };
  add((rng() - 0.5) * 0.5 * (1 - slab), 1, (rng() - 0.5) * 0.5 * (1 - slab), 0.9 + 0.1 * rng());
  for (let k = 0; k < K; k++) {
    const a = yaw + ((k + (rng() - 0.5) * 0.55) / K) * Math.PI * 2, e = -0.3 + 0.62 * rng();
    add(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a), 0.92 + 0.12 * rng());
  }
  for (let k = 0; k < K; k++) {
    const a = yaw + ((k + 0.5 + (rng() - 0.5) * 0.5) / K) * Math.PI * 2, e = 0.4 + 0.55 * rng();
    add(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a), (0.88 + 0.1 * rng()) * (1 + 0.14 * slab));
  }
  add(0, -1, 0, 1);                                              // the buried base
  const tone = [];
  for (let i = 0; i < planes.length; i++) tone.push(0.94 + 0.12 * rng());
  const crackA = rng(), crackB = rng(), crackC = rng(), crackD = rng();
  const salt = Math.floor(rng() * 9973);
  const c0 = col0;
  const amb = opts.amb != null ? opts.amb : 0.5, sunK = opts.sun != null ? opts.sun : 0.62;
  const moss = opts.moss || 0, lichen = opts.lichen || 0, cracks = opts.cracks != null ? opts.cracks : 1;
  const mossC = opts.mossColor || [0.2, 0.26, 0.1];
  const zc = -d;
  const dens = out.density || 1, dk = out.detailK || 1;
  // the tone of a facet: baked sun, steeper steps than shade()'s defaults so facets read apart
  const faceTone = (n, i) => {
    const l = Math.max(0, n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]);
    let k = (amb + sunK * l) * tone[i];
    if (n[1] < -0.05) k *= 0.72 + 0.28 * (1 + n[1]);              // overhangs and undersides
    return [c0[0] * k, c0[1] * k, c0[2] * k];
  };
  let emitted = 0;
  const put = (px, py, pz, sx, sy, sz, c, q, o = 1) => {
    if (out(px, py, pz, sx, sy, sz, c[0], c[1], c[2], o, q[0], q[1], q[2], q[3], kind, move)) emitted++;
  };
  // ---- tiny: a few pixels tall. Three tight ellipsoids, each inside the form ----
  const px = (1158 * (ry + Math.min(rx, rz) * 0.5)) / Math.max(1, d) * Math.sqrt(Math.min(1, dens));
  if ((opts.s == null && px < 7) || (opts.n != null && opts.n < 8)) {
    const top = faceTone([0, 1, 0], 0), side = faceTone(norm3(0, 0.2, 1), 1), base = mul3(faceTone(norm3(0.6, -0.2, 0.8), 2), 0.7);
    put(x, y0 + ry * 0.22, zc, rx * 0.46, Math.max(0.05, ry * 0.2), rz * 0.42, base, Q_ID);
    put(x, y0 + ry * 0.45, zc + rz * 0.12, rx * 0.44, ry * 0.24, rz * 0.4, side, Q_ID);
    put(x - rx * 0.05, y0 + ry * 0.72, zc, rx * 0.34, ry * 0.13, rz * 0.32, top, Q_ID);
    return emitted;
  }
  // ---- facets ----
  // the camera over a pass: from 0.9 d to the left of the rock to 0.9 d to its right, 2.6 m up
  const camY = 2.6 - cy;
  const R = 2.2 * Math.max(rx, hy, rz);
  const faces = [];
  let area = 0;
  for (let i = 0; i < planes.length; i++) {
    const [nx, ny, nz, h] = planes[i];
    if (ny < -0.9) continue;                                     // the buried base
    // basis in the plane
    let ux, uy, uz;
    if (Math.abs(ny) < 0.9) { ux = nz; uy = 0; uz = -nx; } else { ux = 1; uy = 0; uz = 0; ux -= nx * nx; uy -= nx * ny; uz -= nx * nz; }
    const lu = Math.hypot(ux, uy, uz); ux /= lu; uy /= lu; uz /= lu;
    const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
    const p0 = [nx * h, ny * h, nz * h];
    // constraints A a + B b <= C from every other plane, and the polygon they cut from a square
    const cons = [];
    let poly = [[-R, -R], [R, -R], [R, R], [-R, R]];
    for (let j = 0; j < planes.length && poly.length; j++) {
      if (j === i) continue;
      const P = planes[j];
      const A = P[0] * ux + P[1] * uy + P[2] * uz, B = P[0] * vx + P[1] * vy + P[2] * vz;
      const Cc = P[3] - (P[0] * p0[0] + P[1] * p0[1] + P[2] * p0[2]);
      const L = Math.hypot(A, B);
      if (L < 1e-6) { if (Cc < 0) poly = []; continue; }
      cons.push([A / L, B / L, Cc / L]);
      const np = [];
      for (let k = 0; k < poly.length; k++) {
        const p = poly[k], q = poly[(k + 1) % poly.length];
        const fp = Cc - A * p[0] - B * p[1], fq = Cc - A * q[0] - B * q[1];
        if (fp >= 0) np.push(p);
        if ((fp >= 0) !== (fq >= 0)) { const t = fp / (fp - fq); np.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
      }
      poly = np;
    }
    if (poly.length < 3) continue;
    let A2 = 0, ca = 0, cb = 0;
    for (let k = 0; k < poly.length; k++) {
      const p = poly[k], q = poly[(k + 1) % poly.length], cr = p[0] * q[1] - q[0] * p[1];
      A2 += cr; ca += (p[0] + q[0]) * cr; cb += (p[1] + q[1]) * cr;
    }
    const fa = Math.abs(A2) / 2;
    if (fa < 1e-6) continue;
    ca /= 3 * A2; cb /= 3 * A2;
    // seen at all over the pass? (a convex facet faces the eye when (eye - centroid) . n > 0)
    const fx = p0[0] + ux * ca + vx * cb, fy = p0[1] + uy * ca + vy * cb, fz = p0[2] + uz * ca + vz * cb;
    const base = nx * (-fx) + ny * (camY - fy) + nz * (d - fz);
    if (base + Math.abs(nx) * 0.9 * d <= 0) continue;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const p of poly) { a0 = Math.min(a0, p[0]); a1 = Math.max(a1, p[0]); b0 = Math.min(b0, p[1]); b1 = Math.max(b1, p[1]); }
    faces.push({ i, poly, n: [nx, ny, nz], u: [ux, uy, uz], v: [vx, vy, vz], p0, cons, a0, a1, b0, b1, ca, cb, q: quatUpTo(nx, ny, nz) });
    area += fa;
  }
  // splat radius: from the distance, coarser if the rock would take more than n splats
  const nMax = opts.n || 600;
  let perim = 0;
  for (const f of faces) for (let k = 0; k < f.poly.length; k++) { const p = f.poly[k], q = f.poly[(k + 1) % f.poly.length]; perim += Math.hypot(q[0] - p[0], q[1] - p[1]); }
  // (never coarser than a fifth of the rock's smallest half-size unless the count forces it: a
  // facet needs a few splats across it to have an edge)
  let s = opts.s || Math.max(0.025, Math.min(0.0032 * d * 1.2 * dk / Math.sqrt(dens), 0.2 * Math.min(rx, hy, rz)), 0.0007 * d);
  // about area / (1.3 s)^2 splats inside the facets and 1.6 perim / s along their edges: at most nMax
  const sN = (1.6 * perim + Math.sqrt(2.56 * perim * perim + (4 * nMax * area) / 1.69)) / (2 * nMax);
  s = Math.max(s, sN, Math.min(rx, ry, rz) * 0.07);
  // but a rock more than about 20 px tall keeps a few splats across every facet, unless the caller
  // set n under 20 to keep it cheap (one splat a facet reads as a lumpy blob again at that size)
  if (px >= 20 && opts.s == null && !(opts.n < 20)) s = Math.min(s, 0.29 * Math.min(rx, ry, rz));
  const g = 1.3 * s;
  // a coarse rock (far, or kept cheap with a small n): one splat in the middle of each facet
  const coarse = s > 0.3 * Math.min(rx, ry, rz);
  // the core: dark, opaque and well inside, so no crease between facets ever opens onto the ground
  const core = mul3(faceTone(norm3(0.3, 0.2, 0.8), 1), 0.85);
  put(x, cy, zc, rx * 0.36, hy * 0.36, rz * 0.36, core, Q_ID);
  // cracks: one or two dark lines where a plane across the rock meets its surface, running over the
  // faces the window sees for part of the rock's width (drawn by darkening the splats they cross)
  const crk = [];
  if (cracks > 0 && s < Math.min(rx, ry) * 0.3) {
    for (let k = 0; k < Math.min(2, cracks); k++) {
      const t = (0.15 + 0.7 * (k ? crackC : crackA)) * Math.PI;       // never quite level
      crk.push([Math.cos(t), Math.sin(t), ((k ? crackD : crackB) - 0.5) * rx * 0.8]);
    }
  }
  for (const f of faces) {
    const c = faceTone(f.n, f.i);
    const [ux, uy, uz] = f.u, [vx, vy, vz] = f.v, p0 = f.p0, q = f.q;
    const edgeDist = (a, b) => { let e = Infinity; for (const k of f.cons) e = Math.min(e, k[2] - k[0] * a - k[1] * b); return e; };
    const mossK = moss * smooth(0.3, 0.75, f.n[1]);
    // one splat at (a, b) in the facet: round, sg across, flat in the plane; or, given an edge
    // direction (ta, tb), long along the edge and narrow across it
    const one = (a, b, sg, ta, tb, sl) => {
      const lx = p0[0] + ux * a + vx * b, ly = p0[1] + uy * a + vy * b, lz = p0[2] + uz * a + vz * b;
      if (cy + ly + sg < y0 - 0.02) return;                          // under the ground
      let cc = c;
      // the foot of the rock darkens toward the ground: the contact line
      if (f.n[1] < 0.6) cc = mul3(cc, 0.62 + 0.38 * smooth(0, 0.3 * ry, cy + ly - y0));
      const wx = lx, wy = cy + ly;                                     // (rock-local x: a rock cut by a chunk border gets one pattern)
      if (mossK > 0) { const m = smooth(0.48, 0.6, noise2(wx / (0.4 * rx + 0.2), lz / (0.4 * rz + 0.2), salt)); if (m > 0) cc = mix3(cc, mul3(mossC, 0.75 + 0.35 * f.n[1]), m * mossK); }
      if (lichen > 0) { const m = smooth(0.74, 0.8, noise2(wx / (0.25 * rx + 0.1) + 3.1, (wy + lz) / (0.25 * ry + 0.1), salt + 1)); if (m > 0) cc = mix3(cc, mul3([0.62, 0.62, 0.56], 0.6 + 0.4 * Math.max(0, f.n[1])), m * lichen * 0.6); }
      for (const k of crk) {
        if (f.n[2] > -0.2 && Math.abs(k[0] * lx + k[1] * ly - k[2]) < s * 0.5 && Math.abs(k[0] * ly - k[1] * lx) < Math.max(rx, hy) * 0.6) { cc = mul3(cc, 0.5); break; }
      }
      if (ta == null) { put(x + lx, wy, zc + lz, sg, sg * 0.16, sg, cc, q); return; }
      const ex = ux * ta + vx * tb, ey = uy * ta + vy * tb, ez = uz * ta + vz * tb;
      put(x + lx, wy, zc + lz, sl, sg * 0.16, sg, cc, frameQuat(ex, ey, ez, f.n[0], f.n[1], f.n[2]));
    };
    if (coarse) { const e = edgeDist(f.ca, f.cb); if (e > 0) one(f.ca, f.cb, Math.min(s, e / 1.4)); continue; }
    const na = Math.max(1, Math.floor((f.a1 - f.a0) / g)), nb = Math.max(1, Math.floor((f.b1 - f.b0) / g));
    const oa = f.a0 + ((f.a1 - f.a0) - (na - 1) * g) / 2, ob = f.b0 + ((f.b1 - f.b0) - (nb - 1) * g) / 2;
    let placed = 0;
    for (let ia = 0; ia < na; ia++) {
      for (let ib = 0; ib < nb; ib++) {
        const a = oa + ia * g + ((ib & 1) ? g * 0.25 : -g * 0.25), b = ob + ib * g;
        const e = edgeDist(a, b);
        if (e < s * 0.8) continue;
        one(a, b, Math.min(s, e / 1.5));
        placed++;
      }
    }
    // the rim: along each edge, a row of splats long along it and narrow across, set in by their
    // own reach, so the facet ends in a line rather than a fringe
    const sw = s * 0.36, inset = sw * 1.9;
    const P = f.poly;
    for (let k = 0; k < P.length; k++) {
      const p = P[k], q2 = P[(k + 1) % P.length];
      let ta = q2[0] - p[0], tb = q2[1] - p[1];
      const L = Math.hypot(ta, tb);
      if (L < inset * 2.2) continue;
      ta /= L; tb /= L;
      let na2 = -tb, nb2 = ta;                                         // inward normal: toward the middle
      if ((f.ca - p[0]) * na2 + (f.cb - p[1]) * nb2 < 0) { na2 = -na2; nb2 = -nb2; }
      const m = Math.max(1, Math.round((L - 2 * inset) / (s * 1.3)));
      const sl = Math.min(s, ((L - 2 * inset) / m) * 0.62);
      for (let j = 0; j < m; j++) {
        const t = inset + ((j + 0.5) / m) * (L - 2 * inset);
        const a = p[0] + ta * t + na2 * inset, b = p[1] + tb * t + nb2 * inset;
        if (edgeDist(a, b) < inset * 0.85) continue;
        one(a, b, sw, ta, tb, Math.max(sl, sw));
        placed++;
      }
      // the crease itself, behind the two rims that meet there: a darker row sunk into the rock by
      // its own reach, so the seam between facets never opens onto what lies behind
      const sc = s * 0.5, mc = Math.max(1, Math.round(L / (s * 1.2))), cc = mul3(c, 0.85);
      const qe = frameQuat(ux * ta + vx * tb, uy * ta + vy * tb, uz * ta + vz * tb, f.n[0], f.n[1], f.n[2]), scl = Math.max(sc, (L / mc) * 0.62);
      for (let j = 0; j < mc; j++) {
        const t = ((j + 0.5) / mc) * L;
        const a = p[0] + ta * t + na2 * sc * 1.4, b = p[1] + tb * t + nb2 * sc * 1.4;
        const lx = p0[0] + ux * a + vx * b - f.n[0] * sc * 1.6, ly = p0[1] + uy * a + vy * b - f.n[1] * sc * 1.6, lz = p0[2] + uz * a + vz * b - f.n[2] * sc * 1.6;
        if (cy + ly + sc < y0 - 0.02) continue;
        put(x + lx, cy + ly, zc + lz, scl, sc, sc, cc, qe);
      }
    }
    if (!placed) {                                                   // a narrow facet: one splat at its middle
      const e = edgeDist(f.ca, f.cb);
      if (e > 0) one(f.ca, f.cb, Math.min(s, e / 1.8));
    }
  }
  // the seat: a dark contact line on the ground along the camera side of the base
  if (opts.seat !== false && s < Math.min(rx, rz) * 0.6) {
    const ss = Math.max(s * 0.5, 0.03), m = Math.max(3, Math.min(20, Math.round((Math.PI * (rx + rz) * 0.35) / (ss * 1.5))));
    for (let k = 0; k < m; k++) {
      const t = 0.15 * Math.PI + ((k + 0.5) / m) * 0.7 * Math.PI;
      put(x + Math.cos(t) * rx * 0.8, y0 + 0.03, zc + Math.sin(t) * rz * 0.85, ss * 1.1, ss * 0.1, ss * 0.7, ROCK_SEAT, quatYaw(-t - Math.PI / 2), 0.8);
    }
  }
  return emitted;
}
// A rock or boulder sitting on the ground: facetRock() at (x, d), r its half-length along the line.
// opts as facetRock() plus { y (base height; default the lowest ground under it), h (height,
// default 0.9 r), depth (half-depth, default 0.9 r) }
export function* rock(ctx, out, x, d, r, opts = {}) {
  out = asOut(ctx, out);
  const y0 = opts.y != null ? opts.y : Math.min(groundY(ctx, x, d), groundY(ctx, x - r * 0.8, d), groundY(ctx, x + r * 0.8, d), groundY(ctx, x, d + r * 0.7), groundY(ctx, x, d - r * 0.7));
  facetRock(out, x, y0, d, r, opts.h || r * 0.9, opts.depth || r * 0.9, { color: ctx.palette.rock || [0.45, 0.44, 0.42], ...opts, rng: opts.rng || ctx.rng });
  if (out.due()) yield;
}

// ---------------------------------------------------------------------------------------------
// Surreal pieces (gate them on ctx.dials so level 0 never shows them)
// ---------------------------------------------------------------------------------------------

// A floating island: a grassy, gently domed top over a tapering root of earth and chalk.
//   x, y (height of the top surface), d, r (radius). opts: { n, top, earth, rng, trees (count), treeColor }
export function* floatingIsland(ctx, out, x, y, d, r, opts = {}) {
  out = asOut(ctx, out);
  const rng = opts.rng || ctx.rng;
  const n = Math.max(30, Math.round(opts.n || 600));
  const top = opts.top || [0.34, 0.48, 0.2], earth = opts.earth || [0.34, 0.25, 0.18], chalk = opts.chalk || [0.66, 0.64, 0.57];
  const depth = r * (1.0 + 0.6 * rng());
  // Seen from rail level the top surface is hidden: what reads is a green rim, the trees on top and
  // the underside of earth and chalk. Most splats go there.
  const rimN = Math.round(n * 0.3), rootN = Math.round(n * 0.5), topN = n - rimN - rootN;
  const lump = (a) => 1 + 0.18 * Math.sin(a * 3 + r) + 0.1 * Math.sin(a * 5 + 1.3 * r);
  const sTop = Math.sqrt((Math.PI * r * r) / Math.max(1, topN)) * 0.9;
  for (let i = 0; i < topN; i++) {
    const a = rng() * Math.PI * 2, rr = Math.sqrt(rng()) * r * lump(a);
    const px = x + Math.cos(a) * rr, pd = d + Math.sin(a) * rr * 0.8;
    const py = y + r * 0.06 * (1 - (rr / r) ** 2);
    const c = jitter(shade(top, 0, 1, 0.2, 0.7, 0.4), rng, 0.12);
    out(px, py, -pd, sTop, sTop * 0.2, sTop, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.SURREAL);
    if (out.due()) yield;
  }
  // the rim: turf and grass hanging over the edge, camera side first
  const sRim = Math.max(r * 0.05, Math.sqrt((2 * Math.PI * r * r * 0.15) / Math.max(1, rimN)));
  for (let i = 0; i < rimN; i++) {
    const a = (rng() < 0.75 ? (rng() - 0.5) * Math.PI * 1.2 + Math.PI / 2 : rng() * Math.PI * 2);
    const rr = r * lump(a) * (0.97 + 0.05 * rng());
    const px = x + Math.cos(a) * rr, pd = d - Math.sin(a) * rr * 0.8;
    const py = y - rng() * r * 0.12;
    const c = jitter(shade(mix3(top, [0.24, 0.34, 0.14], rng()), Math.cos(a) * 0.5, 0.3, Math.sin(a), 0.62, 0.5), rng, 0.12);
    out(px, py, -pd, sRim, sRim * 0.8, sRim * 0.7, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.SURREAL);
    if (out.due()) yield;
  }
  const sRoot = Math.sqrt((Math.PI * r * depth) / Math.max(1, rootN)) * 0.95;
  for (let i = 0; i < rootN; i++) {
    const f = Math.pow(rng(), 0.75);                 // 0 at the rim, 1 at the tip
    const a = (rng() - 0.5) * Math.PI * 1.3 + Math.PI / 2;   // camera-facing half
    const rr = r * lump(a) * Math.pow(1 - f, 0.8) * (0.9 + 0.1 * rng());
    const px = x + Math.cos(a) * rr, pd = d - Math.sin(a) * rr * 0.8;
    const py = y - 0.1 * r - f * depth;
    const band = Math.sin(f * 26 + Math.sin(a * 1.3) * 0.6) > 0.8 ? 1 : 0;   // thin chalk strata
    let c = band ? chalk : earth;
    c = shade(c, Math.cos(a) * 0.6, -0.4, Math.sin(a), 0.6, 0.3);
    c = jitter(mul3(c, 1 - 0.3 * f), rng, 0.1);
    out(px, py, -pd, sRoot, sRoot * 0.7, sRoot * 0.6, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.SURREAL);
    if (out.due()) yield;
  }
  const trees = opts.trees != null ? opts.trees : 1 + Math.floor(rng() * 3);
  for (let t = 0; t < trees; t++) {
    const a = rng() * Math.PI * 2, rr = Math.sqrt(rng()) * r * 0.6;
    const th = r * (0.3 + 0.2 * rng());
    yield* broadleaf(ctx, out, x + Math.cos(a) * rr, d + Math.sin(a) * rr * 0.6, { y: y - 0.1, height: th, n: Math.round(n * 0.15), color: opts.treeColor, rng, kind: KIND.SURREAL });
  }
}

// A tall slab standing on the ground: a monolith. opts: { w, h, thick, color, rng, n, yaw }
export function* monolith(ctx, out, x, d, opts = {}) {
  out = asOut(ctx, out);
  const rng = opts.rng || ctx.rng;
  const w = opts.w || 40, h = opts.h || 200, col = opts.color || [0.1, 0.1, 0.11];
  const s = Math.max(Math.sqrt((w * h) / (opts.n || 300)) * 0.8, 0.5);
  const base = groundY(ctx, x, d) - h * 0.05;
  const q = quatYaw(opts.yaw || 0);
  yield* face(out, [x - w / 2, base, -d], 1, 0, 0, 0, 1, 0, w, h * 1.05, s, (a, b) => {
    const c = shade(col, 0, 0.1, 1, 0.75, 0.3);
    return mul3(c, 0.9 + 0.25 * b);
  }, q, KIND.SURREAL, rng);
}
