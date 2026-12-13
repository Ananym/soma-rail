// The shows: what the music sets off on screen (CONTRACT: director state.event), and the small
// things that come and go between times. Each show is a short piece of engine-owned splats (or a
// sky effect), made when it starts and disposed when it is over, so nothing is spent between shows.
// There are two tiers, and one show of each may run at once:
//   highlights  set off by a drop (a high point of the music): exciting, and driven hard by the
//               music while they run. A breakdown brings one of a scenery's calmer set pieces.
//   ambients    on their own clock, one a while after the last: small, far or brief things that keep
//               the scene alive, only lightly musical.
// Which shows a scenery has in each tier, and at what hours, is the EVENTS table near the end of
// this file: every scenery has its own. The shows in ./shows (one file each) are: lasers, jets,
// murmuration, avalanche, breach (whales, dolphins), contrail, helicopter, satellite, rainbow,
// blimp, rider, caravan, dustdevil, raptors. The shows in this file:
//   train      a train passing on the other track: a dark rush that fills the window
//   flock      forty to ninety birds lifting off together and wheeling away (rooks, egrets,
//              flamingos, parrots, gulls: by scenery)
//   fireworks  five to nine shells over a distant town, launched and burst on the beat
//   meteors    a meteor shower through the sky shader
//   balloons   hot-air balloons lifting off (style paraglider: paragliders coming down)
//   lanterns   a couple of hundred sky lanterns let go together
//   kites      a festival of kites
//   flurry     petals, leaves, a snow squall or butterflies carried past the glass (by style; and,
//              quieter, dragonflies, thistledown, spindrift or sea spray)
//   fireflies  a meadow of them beside the line (style sync: flashing together on the beat)
//   herd       horses, vicunas, gazelles, reindeer, mustangs or camels at the gallop beside the
//              train, or deer bounding (by style)
//   skein      geese, cranes, swans or pelicans in a V
// Most take opt.n, a count, for a small version of themselves as an ambient show.
//   lightning  strikes in the distance that light the land
//   aurora     curtains of light across the sky
//   drones     a drone show over the city
//   aircraft   an airliner low on its approach
//   sandstorm  the air closing in, and sand streaming past
// Every show is a pure function of its own clock and a seed, so `eventT=` can hold any moment for
// a still. Splats are tagged SOLID (kit.js MOVE.SOLID): they are not thrown about by the dreamlike
// scatter, which would also re-roll each frame for splats that are rewritten every frame.
import { tagLast } from './sparkPatch.js';
import { CAMERA_HEIGHT } from './layers.js';
import { hashInts, makeRng } from './rng.js';
import * as lasers from './shows/lasers.js';
import * as jets from './shows/jets.js';
import * as murmuration from './shows/murmuration.js';
import * as avalanche from './shows/avalanche.js';
import * as breach from './shows/breach.js';
import * as contrail from './shows/contrail.js';
import * as helicopter from './shows/helicopter.js';
import * as satellite from './shows/satellite.js';
import * as rainbow from './shows/rainbow.js';
import * as blimp from './shows/blimp.js';
import * as rider from './shows/rider.js';
import * as caravan from './shows/caravan.js';
import * as dustdevil from './shows/dustdevil.js';
import * as raptors from './shows/raptors.js';
import { GAITS, stride, foot, bones } from './shows/gait.js';

const SHOW_MODULES_NAMES = ['lasers', 'jets', 'murmuration', 'avalanche', 'breach', 'contrail', 'helicopter', 'satellite', 'rainbow', 'blimp', 'rider', 'caravan', 'dustdevil', 'raptors'];
export const SHOWS = ['train', 'flock', 'fireworks', 'meteors', 'balloons', 'lanterns', 'kites', 'flurry', 'fireflies', 'herd', 'skein', 'lightning', 'aurora', 'drones', 'aircraft', 'sandstorm', ...SHOW_MODULES_NAMES];
const SHOW_MODULES = [lasers, jets, murmuration, avalanche, breach, contrail, helicopter, satellite, rainbow, blimp, rider, caravan, dustdevil, raptors];                // the shows kept in ./shows, each { name, make }
const AMBIENT_FIRST = [10, 25], AMBIENT_GAP = [18, 40];   // seconds: into a scenery before its first ambient show, and from one's end to the next
const SOLID = 10;                       // kit.js MOVE.SOLID
const SHARP = 10 | 16;                  // SOLID, and spared most of the world's motion blur (sparkPatch.js): for what keeps pace with the train
// The birds of a flock, by scenery: colours (a bird takes one), size, wing beats a second. Rooks elsewhere.
const EGRETS = { cols: [[0.8, 0.8, 0.77]], mag: 1.6, hz: 2.2 };
const FLOCKS = {
  karst: EGRETS, monsoon: EGRETS, fuji: EGRETS, bayou: EGRETS,
  atlantic: { cols: [[0.8, 0.8, 0.78], [0.72, 0.73, 0.75]], mag: 1.6, hz: 2.4 },                                     // gulls
  saltflat: { cols: [[0.8, 0.45, 0.45], [0.8, 0.56, 0.55], [0.78, 0.36, 0.4]], mag: 1.9, hz: 2.2 },                 // flamingos
  tropics: { cols: [[0.1, 0.6, 0.2], [0.8, 0.12, 0.08], [0.1, 0.3, 0.75], [0.8, 0.7, 0.1], [0.1, 0.6, 0.2]], mag: 1.7, hz: 3.6 },   // parrots
  _: { cols: [[0.05, 0.05, 0.06]], mag: 1.5, hz: 3.2 },
};

export function createEvents({ THREE, SplatMesh, PackedSplats, scene, sky, director, params, reducedMotion }) {
  const S = director.state;
  const tmp = { c: new THREE.Vector3(), s: new THREE.Vector3(), q: new THREE.Quaternion(), col: new THREE.Color() };
  const AXIS_Z = new THREE.Vector3(0, 0, 1);
  // Two shows may run at once, one of each tier: a highlight (set off by the music's events) and an
  // ambient one (on its own time). Each: { kind, opt, t, direct, moved, from, obj }
  const TIERS = ['high', 'amb'], slots = { high: null, amb: null };
  let lastSeq = S.event ? S.event.seq : 0, lastFire = '', pending = '', fired = 0;
  let landFor = {};                     // the terrain as the scenery draws it, made once per scenery (see update)
  let ambDue = -1, ambCount = 0;       // S.time the next ambient show is due at (-1: not yet set)
  const lastKeys = { high: [], amb: [] };   // the shows lately run in each tier, newest last (see choose)

  // ---- splat helpers ---------------------------------------------------------------------------
  // push(packed, x, y, z, sx, sy, sz, r, g, b, a, rotZ): one splat, tagged SOLID.
  function push(packed, x, y, z, sx, sy, sz, r, g, b, a = 1, rotZ = 0, cls = SOLID) {
    tmp.c.set(x, y, z); tmp.s.set(sx, sy, sz); tmp.col.setRGB(r, g, b);
    if (rotZ) tmp.q.setFromAxisAngle(AXIS_Z, rotZ); else tmp.q.set(0, 0, 0, 1);
    packed.pushSplat(tmp.c, tmp.s, tmp.q, a, tmp.col); tagLast(packed, cls);
  }
  // set(...): rewrite splat i in place (for the shows that move their splats on the CPU).
  const view = { packedArray: null, numSplats: 0 };
  function set(packed, i, x, y, z, sx, sy, sz, r, g, b, a = 1, rotZ = 0, cls = SOLID) {
    tmp.c.set(x, y, z); tmp.s.set(sx, sy, sz); tmp.col.setRGB(r, g, b);
    if (rotZ) tmp.q.setFromAxisAngle(AXIS_Z, rotZ); else tmp.q.set(0, 0, 0, 1);
    packed.setSplat(i, tmp.c, tmp.s, tmp.q, a, tmp.col);
    view.packedArray = packed.packedArray; view.numSplats = i + 1; tagLast(view, cls);
  }
  // A hidden splat sits behind the eye, where the renderer drops it.
  const hide = (packed, i) => set(packed, i, 0, 0, 100, 0.01, 0.01, 0.01, 0, 0, 0, 0);
  function meshOf(packed) { const m = new SplatMesh({ packedSplats: packed }); scene.add(m); return m; }
  function drop(m, packed) { scene.remove(m); m.dispose(); packed.dispose(); }
  function touched(m, packed) { packed.needsUpdate = true; m.updateVersion(); }

  // =================================================================================================
  // 1. The train on the other track. Its near side is 2 m from the eye, taller than the window; it
  // comes the other way at its own speed plus ours. Four carriage meshes are built (the cab end,
  // two middles and the tail end, which is a cab too, mirrored) and each frame each is stood where
  // the carriage of its kind nearest the eye is: at 2 m only one carriage end is ever in view.
  // =================================================================================================
  const LIVERIES = [
    { body: [0.07, 0.1, 0.24], stripe: [0.75, 0.76, 0.78], end: [0.85, 0.68, 0.06], door: [0.07, 0.1, 0.24], roof: [0.3, 0.31, 0.33] },
    { body: [0.36, 0.06, 0.07], stripe: [0.78, 0.7, 0.52], end: [0.85, 0.68, 0.06], door: [0.36, 0.06, 0.07], roof: [0.24, 0.24, 0.25] },
    { body: [0.05, 0.19, 0.12], stripe: [0.8, 0.66, 0.1], end: [0.85, 0.68, 0.06], door: [0.8, 0.66, 0.1], roof: [0.26, 0.27, 0.27] },
    { body: [0.13, 0.14, 0.15], stripe: [0.72, 0.09, 0.07], end: [0.72, 0.08, 0.06], door: [0.72, 0.09, 0.07], roof: [0.3, 0.3, 0.31] },
    { body: [0.6, 0.62, 0.64], stripe: [0.08, 0.2, 0.5], end: [0.85, 0.68, 0.06], door: [0.08, 0.2, 0.5], roof: [0.34, 0.35, 0.36], lower: [0.08, 0.2, 0.5] },
  ];
  const CAR = 24, GAP = 1.4, SIDE_Z = -2.0, NOSE = 4.6;
  function makeTrain(rng, ctx) {
    const liv = LIVERIES[Math.floor(rng() * LIVERIES.length)];
    const n = 6 + Math.floor(rng() * 3);
    const own = 24 + 8 * rng();                                  // its own speed, m/s
    const lit = ctx.dusk;
    const ground = (d) => ctx.terrain.height(S.travelled, d);   // near the track the ground only varies with distance out
    // cab: 1 = the front (nose at u = 0), -1 = the tail (nose at u = CAR, red lamps), 0 = a middle
    function car(cab) {
      const packed = new PackedSplats();
      packed.ensureSplats(1400);
      const P = (u, ...a) => push(packed, cab < 0 ? CAR - u : u, ...a);
      const nu = (u) => (cab ? u : 99);                          // distance from the nose
      const top = (u) => (nu(u) < NOSE ? 1.5 + 2.35 * (1 - (1 - nu(u) / NOSE) ** 2) : 3.85);
      // doors and windows along the side (the window pitch varies, so it does not strobe)
      // The windows fill the run between the doors exactly, so no stretch of bare wall fills the view.
      const doors = cab ? [[CAR - 4.6, CAR - 3.3], [NOSE + 0.6, NOSE + 1.4]] : [[3.3, 4.6], [CAR - 4.6, CAR - 3.3]];
      const wins = [];
      if (!cab) wins.push([0.5, 3.0, rng()]);
      wins.push([CAR - 3.0, CAR - 0.5, rng()]);
      {
        const a = cab ? NOSE + 1.8 : 4.95, b = CAR - 4.95, ws = [], ps = [];
        for (let len = 0; ;) {
          const w = 1.6 + 0.7 * rng(), p = 0.42 + 0.14 * rng();   // (a pillar must outlast the smear)
          if (ws.length && len + w > b - a) break;
          ws.push(w); ps.push(p); len += w + p;
        }
        ps[ps.length - 1] = 0;
        const k = (b - a) / ws.reduce((s, w, i) => s + w + ps[i], 0);
        for (let i = 0, u = a; i < ws.length; i++) { wins.push([u, u + ws[i] * k, rng()]); u += (ws[i] + ps[i]) * k; }
      }
      const inAny = (list, u) => list.find((r) => u >= r[0] && u < r[1]);
      const lower = liv.lower || liv.body;
      // Each column of splats is smeared along the track a little (SX) on top of the shader's own
      // smear for the world going by: the train passes at twice the land's speed.
      const SX = 0.21, STEP = 0.38;
      const glass = (r, u) => {                                  // the window glass, lit by night
        const k = r[2] == null ? 0.5 : r[2];
        P(u, 2.2, SIDE_Z - 0.005, SX, 0.035, 0.02, 0.03, 0.03, 0.035);   // the rubber round the glass
        P(u, 3.0, SIDE_Z - 0.005, SX, 0.035, 0.02, 0.03, 0.03, 0.035);
        if (lit) {
          const g = 0.86 + 0.09 * k, b = 0.6 + 0.2 * k;
          // heads and seat backs against the light, in about half the windows
          if (k > 0.45) P(u, 2.32, SIDE_Z - 0.01, SX, 0.13, 0.02, 0.16, 0.12, 0.1, 1);
          else P(u, 2.32, SIDE_Z - 0.01, SX, 0.13, 0.02, 1.0, g - 0.06, b - 0.08, 0.85);
          P(u, 2.5, SIDE_Z - 0.01, SX, 0.13, 0.02, 1.0, g, b, 0.9 + 0.1 * k);
          P(u, 2.68, SIDE_Z - 0.01, SX, 0.13, 0.02, 1.0, g, b, 0.9 + 0.1 * k);
          P(u, 2.86, SIDE_Z - 0.01, SX, 0.12, 0.02, 1.0, g + 0.04, b + 0.08, 1);
        } else {
          // dark glass by day, the sky reflected in its upper half
          P(u, 2.32, SIDE_Z - 0.01, SX, 0.14, 0.02, 0.025, 0.028, 0.032);
          P(u, 2.5, SIDE_Z - 0.01, SX, 0.14, 0.02, 0.04, 0.045, 0.055);
          P(u, 2.68, SIDE_Z - 0.01, SX, 0.13, 0.02, 0.2 + 0.1 * k, 0.24 + 0.1 * k, 0.3 + 0.08 * k);
          P(u, 2.86, SIDE_Z - 0.01, SX, 0.13, 0.02, 0.42 + 0.1 * k, 0.48 + 0.1 * k, 0.56 + 0.08 * k);
        }
      };
      for (let u = STEP / 2; u < CAR; u += STEP) {
        const tp = top(u), door = inAny(doors, u), win = !door && inAny(wins, u);
        const nose = nu(u) < NOSE + 0.4;
        const main = nose ? liv.end : lower;
        // underframe and bogies, set back under the body
        if (nu(u) > 1.2) {
          P(u, 0.94, SIDE_Z - 0.3, SX, 0.12, 0.05, 0.07, 0.07, 0.075);
          const bogie = (u > 2 && u < 5.2) || (u > CAR - 5.2 && u < CAR - 2);
          if (bogie) { P(u, 0.62, SIDE_Z - 0.2, SX, 0.16, 0.05, 0.05, 0.05, 0.05); P(u, 0.36, SIDE_Z - 0.15, SX, 0.14, 0.05, 0.1, 0.1, 0.1); }
        } else P(u, 0.95, SIDE_Z - 0.1, SX, 0.14, 0.05, ...liv.end);   // the nose's skirt
        // the body below the windows
        for (const y of [1.14, 1.34, 1.54, 1.74, 1.92]) if (y < tp) P(u, y, SIDE_Z, SX, 0.15, 0.02, ...(door ? liv.door : y < 1.2 ? lower.map((v) => v * 0.6) : main));
        if (2.07 < tp) P(u, 2.07, SIDE_Z, SX, 0.055, 0.02, ...(door ? liv.door : nose ? liv.end : liv.stripe));
        // the window band
        if (cab && nu(u) > 0.7 && nu(u) < NOSE + 0.2) {
          // the cab's windscreen, raked back along the nose, with the nose colour below it
          const y0 = Math.max(2.0, tp - 0.95);
          for (let y = 2.2; y < tp - 0.05; y += 0.18) P(u, y, SIDE_Z - 0.02, SX, 0.11, 0.02, ...(y > y0 ? [0.04, 0.045, 0.05] : liv.end));
          if (tp - 0.3 > 2.2) P(u, tp - 0.28, SIDE_Z + 0.01, SX, 0.04, 0.02, 0.5, 0.54, 0.6, 0.7);   // a glint along its top
        } else if (2.3 < tp) {
          if (win) glass(win, u);
          else for (const y of [2.26, 2.48, 2.7, 2.92]) P(u, y, SIDE_Z, SX, 0.16, 0.02, ...(door ? liv.door : liv.body));
          if (door) {                                            // the door's own narrow window
            const mid = (door[0] + door[1]) / 2;
            if (Math.abs(u - mid) < 0.3) for (const y of [2.45, 2.8]) P(u, y, SIDE_Z + 0.01, SX * 0.8, 0.15, 0.02, ...(lit ? [1.0, 0.88, 0.66] : [0.05, 0.06, 0.07]));
          }
        }
        // above the windows, the roof's shoulder curving away
        for (const y of [3.14, 3.34, 3.54, 3.7]) if (y < tp) P(u, y, SIDE_Z, SX, 0.15, 0.02, ...(nose ? liv.end : liv.body));
        if (tp > 3.6) { P(u, 3.86, SIDE_Z - 0.06, SX, 0.09, 0.06, ...liv.roof); P(u, 4.02, SIDE_Z - 0.3, SX, 0.08, 0.15, ...liv.roof.map((v) => v * 0.85)); }
        else { P(u, tp, SIDE_Z - 0.1, SX, 0.09, 0.1, ...liv.roof); }
      }
      // the glint on dark glass by day: a pale streak along part of a few windows
      if (!lit) for (const r of wins) if (rng() < 0.7) { const a = r[0] + rng() * (r[1] - r[0]) * 0.5; P(a + 0.3, 2.93, SIDE_Z + 0.01, 0.35, 0.025, 0.02, 0.75, 0.78, 0.82, 0.85); }
      // the carriage ends, seen at a slant through the gaps: a dark wall and the gangway's bellows
      for (const e of cab ? [CAR] : [0, CAR]) {
        const ue = e === 0 ? 0.03 : CAR - 0.03;
        for (let z = SIDE_Z - 0.3; z > SIDE_Z - 2.7; z -= 0.45) {
          const bellows = z < SIDE_Z - 0.75 && z > SIDE_Z - 2.05;
          for (let y = 1.2; y < 3.9; y += 0.42) {
            if (bellows) P(e === 0 ? -0.35 : CAR + 0.35, y, z, 0.35, 0.22, 0.25, 0.04, 0.04, 0.045);
            else P(ue, y, z, 0.04, 0.22, 0.25, 0.1, 0.1, 0.11);
          }
        }
      }
      // the lamps on the nose: white at the front, with a beam lit ahead on the ground beside the
      // track and in the air (the breath of warning before it bursts in); red at the tail
      if (cab) {
        const day = lit ? 1 : 0.55;
        if (cab > 0) {
          // (the lamps sit high on the nose: from 2.6 m up, the bottom of a landscape window at 2 m
          // is about 1.7 m above the rail)
          P(0.3, 1.72, SIDE_Z + 0.04, 0.16, 0.1, 0.06, 1.0, 0.98, 0.92, 1);
          P(0.1, 1.75, SIDE_Z + 0.06, 1.1, 0.7, 0.3, 1.0, 0.97, 0.9, 0.4 * day);
          for (let k = 0; k < 14; k++) {
            const a = 1.5 + k * 2.0, f = Math.exp(-a / 11);
            for (const d of [3.6, 5.4, 7.6]) P(-a, ground(d) + 0.05, -d, 1.6, 0.05, 1.0 + 0.2 * d, 1.0, 0.96, 0.86, 0.5 * f * day * (d < 5 ? 1 : 0.6));
            if (k < 9) P(-a, 1.9 + 0.05 * a, -3.0, 1.6, 0.6 + 0.06 * a, 0.6, 1.0, 0.97, 0.9, (lit ? 0.32 : 0.14) * f);   // lit air ahead of it
          }
        } else {
          P(0.3, 1.72, SIDE_Z + 0.04, 0.16, 0.1, 0.06, 1.0, 0.1, 0.06, 1);
          P(0.1, 1.74, SIDE_Z + 0.06, 0.55, 0.4, 0.2, 1.0, 0.12, 0.08, 0.35);
        }
      }
      const mesh = meshOf(packed);
      mesh.visible = false;
      return { packed, mesh };
    }
    const front = car(1), mids = [car(0), car(0)], tail = car(-1);
    // the nose reaches the right edge of the window 0.2 s after the event
    const reach = 0.2, x0 = ctx.tanHalfH * -SIDE_Z + reach * (S.speed + own);
    return {
      update(t, moved, pinned) {
        // (held for a still, from the speed now: the first show of a load fires while the train is
        // still getting up to speed)
        const nose = pinned ? ctx.tanHalfH * -SIDE_Z + (reach - t) * (S.speed + own) : x0 - moved - own * t, pitch = CAR + GAP;
        const nearest = (list) => list.reduce((b, k) => (Math.abs(nose + k * pitch + CAR / 2) < Math.abs(nose + b * pitch + CAR / 2) ? k : b), list[0]);
        const odd = [], even = [];
        for (let k = 1; k < n - 1; k++) (k % 2 ? odd : even).push(k);
        const place = (c, k) => { if (k == null) { c.mesh.visible = false; return; } c.mesh.visible = true; c.mesh.position.x = nose + k * pitch; };
        place(front, 0); place(tail, n - 1);
        place(mids[0], odd.length ? nearest(odd) : null); place(mids[1], even.length ? nearest(even) : null);
        return nose + n * pitch > -ctx.tanHalfH * 8 - 40;        // until the tail lamps are well past
      },
      hideAll() { for (const c of [front, tail, ...mids]) c.mesh.visible = false; },
      dispose() { for (const c of [front, tail, ...mids]) drop(c.mesh, c.packed); },
      splats: () => [front, tail, ...mids].reduce((s, c) => s + c.packed.numSplats, 0),
    };
  }

  // =================================================================================================
  // 2. A flock lifting off. The birds start as a cluster on the ground ahead and to the right (the
  // land slides that way), lift in a wave, and wheel up and away, spreading as they climb. Their
  // path is traced once; each frame every bird is redrawn (four splats: body, head, two wings),
  // its wings in one of two frames. Larger than life, like the birds in the biomes.
  // =================================================================================================
  // On each kick a ripple runs through the flock from one side to the other: each bird lifts, its
  // wings flick up and its underside catches the light. opt.n: a covey of a few birds instead.
  function makeFlock(rng, ctx, strength, opt = {}) {
    const F = FLOCKS[ctx.biome.name] || FLOCKS._;
    const n = opt.n ? Math.max(1, Math.round(opt.n)) : Math.round(55 + 45 * Math.min(1, strength) * (0.5 + 0.5 * rng()));
    const sc = Math.sqrt(Math.min(1, n / 70));                  // a covey keeps close, on the ground and in the air
    const d0 = 60 + 50 * rng();
    const xs = ctx.tanHalfH * d0 * (0.5 + 0.2 * rng());       // ahead, to the right: the land slides left
    const y0 = ctx.terrain.height(S.travelled + xs, d0);        // (heights are above the rail, as in the scene)
    // (not much over life size: at two and a half times, a flock of rooks was taken for a flock of
    // eagles, which do not flock)
    const mag = F.mag, flapHz = F.hz;
    // the flock's middle: a climbing turn, traced every 0.05 s for 12 s
    const DT = 0.05, path = [];
    {
      let x = 0, y = 0, z = 0, th = 0.15 + 0.2 * rng();
      const om = (0.17 + 0.1 * rng()), vMax = Math.max(9, Math.min(19, 0.6 * S.speed)) * (0.95 + 0.1 * rng());   // flying the train's way, so they stay in view
      for (let i = 0; i <= 240; i++) {
        const tau = i * DT;
        path.push([x, y, z]);
        const v = vMax * (1 - Math.exp(-tau / 0.9));
        const th1 = th + om * Math.max(0, tau - 0.8);
        x += v * Math.cos(th1) * DT; z -= v * Math.sin(th1) * DT;
        y += (6.5 * Math.exp(-tau / 2.6) + 1.6) * DT;
      }
    }
    const at = (tau) => { const f = Math.min(240, Math.max(0, tau / DT)), i = Math.min(239, Math.floor(f)), a = f - i; return path[i].map((v, k) => v + (path[i + 1][k] - v) * a); };
    const birds = [];
    for (let i = 0; i < n; i++) {
      const gx = (rng() - 0.5) * 14 * sc, gz = (rng() - 0.5) * 10 * sc;
      // in the air: a loose, flattened cloud, further out than on the ground
      const a = rng() * 6.283, r = Math.sqrt(rng()), fx = Math.cos(a) * r * 22 * sc;
      birds.push({
        gx, gz, delay: 0.05 * (gx / sc + 7) + 0.35 * rng(),      // a wave from one side of the cluster
        fx, fy: (rng() - 0.5) * 9 * sc, fz: Math.sin(a) * r * 16 * sc, rip: 0.18 * (fx / (22 * sc) + 1),   // (when a kick's ripple reaches it)
        ph: rng() * 6.283, hz: flapHz * (0.85 + 0.3 * rng()), s: mag * (0.85 + 0.3 * rng()), glide: rng(), col: F.cols[Math.floor(rng() * F.cols.length) % F.cols.length],
      });
    }
    const packed = new PackedSplats();
    packed.ensureSplats(n * 4);
    for (let i = 0; i < n * 4; i++) push(packed, 0, 0, 100, 0.01, 0.01, 0.01, 0, 0, 0, 0);
    const mesh = meshOf(packed);
    const ox = xs, oz = -d0, kicks = kickLog();
    return {
      update(t, moved, pinned) {
        mesh.position.x = -moved;
        const ks = kicks.watch(t, pinned);
        let any = false;
        for (let i = 0; i < n; i++) {
          const b = birds[i], j = i * 4, tau = t - b.delay;
          let rp = 0;                                              // the kick's ripple, here and now
          for (const k of ks) { const g = t - k - b.rip; if (g > 0) rp = Math.max(rp, Math.min(1, g / 0.05) * Math.exp(-g / 0.22)); }
          const sp = Math.min(1, Math.max(0, tau) / 4.5), e = sp * sp * (3 - 2 * sp);
          const c = at(Math.max(0, tau));
          const x = ox + c[0] + b.gx + (b.fx - b.gx) * e + 0.7 * Math.sin(1.3 * t + b.ph);
          const z = oz + c[2] + b.gz + (b.fz - b.gz) * e;
          if (tau < 1) rp = 0;
          const y = y0 + 0.25 + c[1] + b.fy * e + 0.5 * Math.sin(1.7 * t + 2 * b.ph) * e + 0.45 * b.s * rp;
          const col = rp > 0.02 ? b.col.map((v) => v + (0.8 - v) * 0.4 * rp) : b.col;   // the underside catching the light
          const d = Math.hypot(x - moved, y - CAMERA_HEIGHT, z), s = b.s, thin = Math.max(0.045 * s, d * 0.0012);
          // fade only at the very end, when they are small and far
          const a = Math.max(0, Math.min(1, (11 - t) / 1.5));
          if (a > 0) any = true;
          if (tau < 0) {                                         // still on the ground: a hunched dark body
            set(packed, j, x, y, z, 0.16 * s, Math.max(0.09 * s, thin), 0.05, ...b.col, a);
            hide(packed, j + 1); hide(packed, j + 2); hide(packed, j + 3);
            continue;
          }
          // heading on screen: mostly along x, nosing up while it climbs
          const v = at(tau + 0.1), dir = Math.sign(v[0] - c[0] || 1), climb = Math.atan2(v[1] - c[1], Math.abs(v[0] - c[0]) + 0.3);
          const tilt = dir * Math.min(0.5, climb * 0.6);
          set(packed, j, x, y, z, 0.17 * s, Math.max(0.06 * s, thin), 0.05, ...col, a, tilt);
          set(packed, j + 1, x + dir * 0.18 * s * Math.cos(tilt), y + 0.18 * s * Math.sin(tilt) + 0.02 * s, z, 0.07 * s, Math.max(0.05 * s, thin), 0.05, ...b.col, a);
          // the wings: up (a V) or down (a shallow arch), gliding now and then once they are high;
          // flicked up high as the ripple passes
          const gliding = tau > 3.5 && Math.sin(0.7 * t + b.glide * 6.283) > 0.55;
          const up = rp > 0.35 ? 1.25 : gliding ? 0.2 : Math.sin(6.283 * b.hz * tau + b.ph) > 0 ? 1 : -0.45;
          const L = 0.56 * s, ang = up > 0 ? 0.62 * up : 0.5 * up;
          for (const side of [-1, 1]) {
            const wx = side * Math.cos(ang) * L * 0.5, wy = Math.sin(ang) * L * 0.5;
            set(packed, j + (side < 0 ? 2 : 3), x + wx, y + 0.02 * s + wy, z, L * 0.5, thin, 0.05, ...col, a, side * ang);
          }
        }
        touched(mesh, packed);
        return t < 12.5 && any;
      },
      hideAll() { mesh.visible = false; },
      dispose() { drop(mesh, packed); },
      splats: () => packed.numSplats,
    };
  }

  // =================================================================================================
  // 3. Fireworks over the distance: shells rise on a trail, burst into 80 to 160 light splats that
  // spread, slow, droop and fade, some with a second ring or a crackle, each lighting a glow in the
  // air round it. They are lights, so they keep their colour at night. One block of splats per
  // shell; only the shells alight are rewritten each frame.
  // =================================================================================================
  const FW_COLOURS = [[1.0, 0.2, 0.14], [1.0, 0.74, 0.32], [0.42, 1.0, 0.46], [0.45, 0.62, 1.0], [1.0, 0.97, 0.92], [0.86, 0.42, 1.0], [0.4, 0.95, 1.0], [1.0, 0.5, 0.75]];
  const TRAIL = 10;
  function makeFireworks(rng, ctx, strength) {
    const nShells = Math.round(5 + 4 * Math.min(1, strength) * (0.5 + 0.5 * rng()));
    const far = Math.max(1300, Math.min(2600, 0.75 * (ctx.biome.hazeDist || 3000)));
    const dBase = 900 + (far - 1100) * rng();
    const tanTop = ctx.tanHalfV * (1 + ctx.shift);
    const shells = [];
    // On the beat: with a tempo to believe (the director's beat clock, S.chase: whole numbers on
    // beats), every shell is launched on a beat and bursts on one, a whole number of beats later.
    // Without one they go up as they please.
    const beatLen = S.bpm > 40 && S.chaseOn > 0.5 ? 60 / S.bpm : 0;
    const riseBeats = beatLen ? Math.max(1, Math.round(1.3 / beatLen)) : 0, chase0 = S.chase;
    let total = 0, launch = beatLen ? (Math.ceil(S.chase + 0.15) - S.chase) * beatLen : 0.15;
    for (let j = 0; j < nShells; j++) {
      const D = dBase * (0.85 + 0.3 * rng());
      const xr = ctx.tanHalfH * D * (-0.55 + 1.1 * rng()) + 0.25 * ctx.tanHalfH * D;   // a little ahead: they drift left
      const g = ctx.terrain.height(S.travelled + xr, D);
      const R = D * (0.11 + 0.06 * rng());                       // the burst's radius when it has spread
      const H = Math.max(150, Math.min(CAMERA_HEIGHT + tanTop * D * 0.8 - g - R, D * (0.14 + 0.16 * rng())));   // well clear of the skyline
      const type = ['peony', 'peony', 'ring', 'willow', 'crackle'][Math.floor(rng() * 5)];
      const c1 = FW_COLOURS[Math.floor(rng() * FW_COLOURS.length)];
      let c2 = FW_COLOURS[Math.floor(rng() * FW_COLOURS.length)]; if (c2 === c1) c2 = FW_COLOURS[4];
      const nStars = 80 + Math.floor(80 * rng()), nRing = type === 'ring' ? 40 + Math.floor(30 * rng()) : 0;
      const rise = beatLen ? riseBeats * beatLen : 1.1 + 0.5 * rng();
      const stars = [];
      for (let i = 0; i < nStars + nRing; i++) {
        // directions spread evenly over a sphere (a spiral), jittered
        const inner = i >= nStars, m = inner ? nRing : nStars, k = inner ? i - nStars : i;
        const yy = 1 - 2 * (k + 0.5) / m, rr = Math.sqrt(1 - yy * yy), ph = k * 2.39996 + rng() * 0.3;
        const jit = 0.92 + 0.12 * rng();
        stars.push({ dx: Math.cos(ph) * rr * jit, dy: yy * jit, dz: Math.sin(ph) * rr * jit, inner, life: (type === 'willow' ? 2.8 : 2.0) * (0.8 + 0.4 * rng()), h: rng() });
      }
      shells.push({ D, xr, g, R, H, type, c1, c2, rise, launch, stars, base: total, count: TRAIL + stars.length + 2, live: false });
      total += TRAIL + stars.length + 2;
      if (beatLen) launch += beatLen * (beatLen < 0.36 ? 2 : 1) * (j % 3 === 2 && rng() < 0.6 ? 0 : 1 + Math.floor(rng() * 3));   // a beat to three apart; now and then two at once
      else launch += 0.5 + 1.2 * rng() * (j % 3 === 2 ? 0.4 : 1);   // now and then two close together
    }
    const end = Math.max(...shells.map((s) => s.launch + s.rise + 3.6));
    const packed = new PackedSplats();
    packed.ensureSplats(total);
    for (let i = 0; i < total; i++) push(packed, 0, 0, 100, 0.01, 0.01, 0.01, 0, 0, 0, 0);
    const mesh = meshOf(packed);
    const TAU = 0.42;
    function drawShell(sh, t) {
      const a0 = t - sh.launch, x = sh.xr, z = -sh.D, px = sh.D * 0.0021;   // about two pixels at this distance
      let i = sh.base;
      const burstY = sh.g + sh.H;
      // the rising trail: a head and sparks left behind it
      for (let k = 0; k < TRAIL; k++) {
        const ta = a0 - k * 0.07;
        if (a0 > sh.rise + 0.15 || ta < 0 || ta > sh.rise) { hide(packed, i++); continue; }
        const f = ta / sh.rise, y = sh.g + sh.H * (1 - (1 - f) * (1 - f));
        const wob = 0.004 * sh.D * Math.sin(ta * 9 + sh.D);
        set(packed, i++, x + wob, y, z, px * (k ? 1.1 : 1.6), px * (k ? 2.2 : 2.6), px, 1.0, 0.8, 0.5, k ? 0.75 * (1 - k / TRAIL) : 1);
      }
      const a = a0 - sh.rise;                                    // age of the burst
      for (const st of sh.stars) {
        const lifeLeft = a < 0 ? -1 : 1 - a / st.life;
        if (lifeLeft <= 0) { hide(packed, i++); continue; }
        const R = sh.R * (st.inner ? 0.55 : 1) * (sh.type === 'willow' ? 0.85 : 1);
        const spread = R * (1 - Math.exp(-a / TAU));
        const vt = sh.type === 'willow' ? 0.5 * R : 0.22 * R;   // how fast a spent star falls, m/s
        const droop = vt * (a - 1.1 * (1 - Math.exp(-a / 1.1)));
        const cx = x + st.dx * spread, cy = burstY + st.dy * spread - droop, cz = z + st.dz * spread;
        // the streak along the way it is going on screen (out, and more and more down)
        const vo = (R / TAU) * Math.exp(-a / TAU), vdn = vt * (1 - Math.exp(-a / 1.1));
        const vx = st.dx * vo, vy = st.dy * vo - vdn, sp = Math.hypot(vx, vy);
        const len = Math.max(px * 1.4, sp * 0.07);
        let c = st.inner ? sh.c2 : sh.c1, op = Math.min(1, 3 * lifeLeft) * (a < 0.12 ? 0.6 + 3.3 * a : 1);
        if (sh.type === 'willow') c = [1.0, 0.66 + 0.1 * st.h, 0.28];
        if (sh.type === 'crackle' && lifeLeft < 0.45) {         // the end of a crackle: white, flickering
          c = FW_COLOURS[4];
          op *= fract(Math.sin((st.h * 997 + Math.floor(a * 22)) * 12.9898) * 43758.5453) > 0.5 ? 1 : 0.1;
        }
        set(packed, i++, cx, cy, cz, len, px * 1.25, px, c[0], c[1], c[2], op, Math.atan2(vy, vx));
      }
      // the glow in the air round the burst, and a flash at its heart
      if (a < 0 || a > 3.2) { hide(packed, i++); hide(packed, i++); }
      else {
        const c = sh.type === 'willow' ? [1.0, 0.7, 0.32] : sh.c1;
        set(packed, i++, x, burstY - 0.15 * sh.R * a, z + 1, sh.R * 0.85, sh.R * 0.85, sh.R * 0.3, c[0], c[1], c[2], 0.22 * Math.exp(-a / 0.5) + 0.07 * Math.max(0, 1 - a / 3.2));
        set(packed, i++, x, burstY, z + 2, sh.R * 0.18, sh.R * 0.18, sh.R * 0.1, 1.0, 0.95, 0.85, 0.9 * Math.exp(-a / 0.09));
      }
    }
    // The show's clock, kept in step with the music: it runs on its own, and while the beat clock
    // is to be believed it is nudged to the nearest beat of it, so the bursts stay on the beat if
    // the tempo drifts. (Held for a still, or with no tempo, it is the plain clock.)
    let tw = 0, lastT = 0;
    return {
      update(tPlain, moved, pinned) {
        if (pinned || !beatLen) tw = tPlain;
        else {
          const dt = Math.max(0, tPlain - lastT);
          tw += dt;
          if (S.chaseOn > 0.5) {
            let e = (S.chase - chase0) * beatLen - tw;
            e -= Math.round(e / beatLen) * beatLen;
            tw += e * Math.min(1, dt * 5);
          }
        }
        lastT = tPlain;
        const t = tw;
        mesh.position.x = -moved;
        let changed = false;
        for (const sh of shells) {
          const live = t >= sh.launch && t < sh.launch + sh.rise + 3.6;
          if (live || sh.live) { drawShell(sh, t); changed = true; }
          sh.live = live;
        }
        if (changed) touched(mesh, packed);
        return t < end;
      },
      hideAll() { mesh.visible = false; },
      dispose() { drop(mesh, packed); },
      splats: () => total,
    };
  }
  const fract = (v) => v - Math.floor(v);

  // =================================================================================================
  // 4. A meteor shower, drawn by the sky shader (sky.shower): eight to fourteen in about six seconds.
  // =================================================================================================
  function makeMeteors(rng, ctx, strength) {
    const n = Math.round(9 + 5 * Math.min(1, strength) * (0.5 + 0.5 * rng()));
    const end = sky.shower(n, 6, Math.floor(rng() * 1e9)) + 0.2;
    return {
      update(t) { sky.showerAt(t); return t < end; },
      hideAll() { sky.showerAt(-1); },
      dispose() { sky.showerAt(null); },
      splats: () => 0,
    };
  }

  // =================================================================================================
  // The shows below belong to particular sceneries (see EVENTS, further down). Each is a few
  // hundred splats at most, rewritten every frame from its own clock. Two frames of reference:
  // a show set in the LAND stands its mesh at -moved, so it slides past as the land does (x is
  // metres ahead of where the eye was when it began); a show in the EYE's frame leaves the mesh at
  // rest (x is metres to the right of the eye now). smooth01 is the usual ease.
  // =================================================================================================
  const smooth01 = (v) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };
  const pick = (rng, list) => list[Math.floor(rng() * list.length) % list.length];
  // a block of n hidden splats and its mesh
  function block(n) {
    const packed = new PackedSplats();
    packed.ensureSplats(n);
    for (let i = 0; i < n; i++) push(packed, 0, 0, 100, 0.01, 0.01, 0.01, 0, 0, 0, 0);
    return { packed, mesh: meshOf(packed), n };
  }
  const blockShow = (B, update, extra = {}) => ({
    update, hideAll() { B.mesh.visible = false; }, dispose() { drop(B.mesh, B.packed); }, splats: () => B.n, ...extra,
  });
  // The beat as a show keeps it. With a tempo to believe, beat k of the show falls at first + k * step
  // seconds of its clock, and clock() nudges that clock onto the director's beat clock each frame as
  // makeFireworks does, so its beats stay on the music if the tempo drifts. With none it is a steady
  // grid of `fallback` seconds from the start: the show still keeps a time, and the live pulses come
  // from the director's stand-in beat. beats(t): beats since the first, whole on beats; next(t): the
  // first beat at or after t. (Call clock once a frame; held for a still it is the plain clock.)
  function beatGrid(fallback = 0.5) {
    const len = S.bpm > 40 && S.chaseOn > 0.5 ? 60 / S.bpm : 0, chase0 = S.chase;
    const step = len || fallback, first = len ? (Math.ceil(chase0 + 0.15) - chase0) * len : 0;
    let tw = 0, lastT = 0;
    return {
      len, step, first,
      clock(t, pinned) {
        if (pinned || !len) tw = t;
        else {
          const dt = Math.max(0, t - lastT);
          tw += dt;
          if (S.chaseOn > 0.5) { let e = (S.chase - chase0) * len - tw; e -= Math.round(e / len) * len; tw += e * Math.min(1, dt * 5); }
        }
        lastT = t;
        return tw;
      },
      beats: (t) => (t - first) / step,
      next: (t) => first + Math.max(0, Math.ceil((t - first) / step - 1e-6)) * step,
    };
  }
  // How many strides (wingbeats, bounds) to a beat, so a natural rate of `hz` lands on the music.
  const perBeat = (G, hz) => [0.5, 1, 2].reduce((b, r) => (Math.abs(Math.log((r / G.step) / hz)) < Math.abs(Math.log((b / G.step) / hz)) ? r : b), 1);
  // The kicks a show answers with something that travels (a ripple, a gust): watch() once a frame
  // notes each kick's onset (S.beatBig's jump) on the show's clock; ages() lists the time since each
  // recent one. Held for a still there is no history, so the kick is read back from the pulse: the
  // pulse decays exponentially, so its height says how long ago it landed.
  function kickLog(keep = 3) {
    let prev = 1, list = [];
    return {
      watch(t, pinned) {
        const v = S.beatBig;
        if (pinned) list = v > 0.04 ? [t + 0.1 * Math.log(v)] : [];
        else { if (v > 0.8 && v > prev + 0.25) { list.push(t); if (list.length > keep) list.shift(); } }
        prev = v;
        return list;
      },
    };
  }
  const hash01 = (a, b) => fract(Math.sin(a * 12.9898 + b * 78.233) * 43758.5453);

  // 5. Hot-air balloons lifting off across the middle distance, or (style 'paraglider') a gaggle of
  // paragliders coming down off the heights. Set in the land; they drift the train's way a little,
  // so they stay in the window for a quarter of a minute or more.
  const BALLOON_COLS = [[0.78, 0.12, 0.1], [0.8, 0.62, 0.08], [0.1, 0.3, 0.62], [0.8, 0.8, 0.76], [0.12, 0.45, 0.25], [0.75, 0.36, 0.08], [0.5, 0.14, 0.5], [0.1, 0.55, 0.6]];
  const ENVELOPE = [[0.85, 0.52], [0.55, 0.83], [0.25, 0.97], [-0.05, 1.0], [-0.35, 0.86], [-0.62, 0.6], [-0.85, 0.34]];   // [height, width] of each band, in radii
  // The burners fire on the beat, each balloon on its own beats (every second to fourth), a flame
  // that flares and dies away within the beat, swelling with the kick, and its glow in the envelope's
  // mouth. The paragliders lean into each bar, one way and then the other. opt.n: one or two (a lone
  // balloon stands a little right of the middle, already in the air, and drifts across).
  function makeBalloons(rng, ctx, strength, opt = {}) {
    const glide = opt.style === 'paraglider', few = opt.n > 0;
    const n = few ? Math.max(1, Math.round(opt.n)) : Math.round((glide ? 6 : 5) + 4 * Math.min(1, strength) * rng());
    const from = S.travelled, per = glide ? 7 : 10;
    const G = beatGrid(0.55);
    const list = [];
    for (let i = 0; i < n; i++) {
      const d = few ? (glide ? 110 + 160 * rng() : 240 + 260 * rng()) + 90 * i : glide ? 90 + 380 * rng() : 200 + 760 * rng() * rng() + 50 * i;
      const x = ctx.tanHalfH * d * (few ? 0.2 + 0.5 * i + 0.25 * rng() : 0.2 + 0.95 * rng());
      let b = pick(rng, BALLOON_COLS); const a = pick(rng, BALLOON_COLS); if (a === b) b = BALLOON_COLS[3];
      list.push({
        d, x, g: ctx.terrain.height(from + x, d), R: (glide ? 5 : 8.5 + 3 * rng()) * (1 + d / 900), a, b,
        h0: few ? (glide ? 40 + 0.25 * d * rng() : 0.06 * d + 0.06 * d * rng()) : glide ? 50 + 0.45 * d * rng() : rng() < 0.45 ? 0 : 0.14 * d * rng(), vy: glide ? -(1.2 + rng()) : (few ? 0.8 : 1.5) + 1.7 * rng(),
        vx: (glide ? 7 : 3) + 4 * rng(), ph: rng() * 6.283,
        every: (G.step < 0.4 ? 2 : 1) * (2 + Math.floor(3 * rng())), off: Math.floor(4 * rng()), lean: rng() < 0.5 ? 1 : -1,
      });
    }
    const B = block(n * per);
    return blockShow(B, (tPlain, moved, pinned) => {
      const t = tPlain, bt = G.beats(G.clock(tPlain, pinned)), bi = Math.floor(bt), bf = bt - bi;
      B.mesh.position.x = -moved;
      let any = false;
      list.forEach((o, k) => {
        let i = k * per;
        const R = o.R, z = -o.d;
        const fade = Math.min(1, t / 1.5);
        if (glide) {
          const x = o.x + o.vx * t + 28 * Math.sin(0.33 * t + o.ph), y = o.g + Math.max(R * 1.5, o.h0 + o.vy * t) + R;
          // the slow swing of its turns, and a lean into each bar that swaps sides on the next
          const bar = Math.floor(bt / 4), into = (bt - 4 * bar) / 4, side = ((bar % 2) + 2) % 2 ? o.lean : -o.lean;
          const bank = 0.25 * Math.cos(0.33 * t + o.ph) + (bt < 0 ? 0 : 0.16 * side * (2 * smooth01(into * 4) - 1));
          for (let j = 0; j < 5; j++) {                          // the canopy: an arch of five cells
            const a = (j - 2) * 0.42 + bank, c = j === 0 || j === 4 ? o.b : o.a;
            set(B.packed, i++, x + Math.sin(a) * R, y + Math.cos(a) * R * 0.55, z, R * 0.24, R * 0.09, R * 0.2, c[0], c[1], c[2], fade, -a * 0.8);
          }
          set(B.packed, i++, x + 0.3 * R * bank, y - R * 0.75, z, R * 0.07, R * 0.16, R * 0.07, 0.08, 0.07, 0.07, fade);   // the pilot
          set(B.packed, i++, x + 0.15 * R * bank, y - R * 0.2, z, R * 0.012, R * 0.45, R * 0.012, 0.2, 0.2, 0.2, 0.5 * fade);   // the lines
          if (x - moved > -ctx.tanHalfH * o.d - 3 * R) any = true;
          return;
        }
        const x = o.x + o.vx * t + 3 * Math.sin(0.2 * t + o.ph), cy = o.g + R * 1.45 + o.h0 + o.vy * Math.max(0, t - 2 * (k % 3));
        ENVELOPE.forEach(([h, w], j) => {
          const c = j % 2 ? o.b : o.a, lit = 1 - 0.12 * j * 0.3;
          set(B.packed, i++, x, cy + h * R, z, w * R * 0.5, R * 0.17, w * R * 0.5, c[0] * lit, c[1] * lit, c[2] * lit, fade);
        });
        set(B.packed, i++, x, cy - R * 1.38, z, R * 0.1, R * 0.09, R * 0.1, 0.16, 0.11, 0.07, fade);                     // the basket
        // the burner, on its beats: flaring on the beat and dying away within it
        const on = bt >= 0 && (bi + o.off) % o.every === 0, burn = on ? Math.exp((-bf * G.step) / 0.4) * (0.75 + 0.25 * S.beatBig) : 0;
        set(B.packed, i++, x, cy - R * (1.1 - 0.06 * burn), z, R * 0.07 * (0.7 + 0.5 * burn), R * 0.16 * (0.6 + 0.6 * burn), R * 0.07, 1.0, 0.72 + 0.1 * burn, 0.3, Math.min(1, 1.3 * burn) * fade);
        set(B.packed, i++, x, cy - R * 0.75, z + 0.5, R * 0.45, R * 0.42, R * 0.3, 1.0, 0.6, 0.25, burn * fade * (ctx.dusk ? 0.42 : 0.12));   // its glow in the mouth
        if (x - moved > -ctx.tanHalfH * o.d - 3 * R) any = true;
      });
      touched(B.mesh, B.packed);
      return any && t < 70;
    });
  }

  // 6. Sky lanterns: two hundred or so paper lanterns let go from one place in waves, rising and
  // spreading on the air. Lights, so they keep their colour at night and swell with the music.
  // They are let go in waves, each on a beat (most of a wave on it, the rest on the beat or two
  // after), and their flames flicker and swell with the hats and snares, each by its own amount.
  // opt.n: a dozen or so, let go from closer by and keeping together.
  function makeLanterns(rng, ctx, strength, opt = {}) {
    const few = opt.n > 0, n = few ? Math.max(1, Math.round(opt.n)) : Math.round(140 + 140 * Math.min(1, strength) * rng());
    const sc = Math.sqrt(Math.min(1, n / 200)) * (few ? 1.4 : 1);   // a handful keep together
    const from = S.travelled, d0 = few ? 130 + 100 * rng() : 90 + 190 * rng(), x0 = ctx.tanHalfH * d0 * (0.75 + 0.3 * rng());   // ahead, at the window's leading edge: the train comes level with them as they climb
    const g = ctx.terrain.height(from + x0, d0), big = 1 + d0 / 220, gauss = () => rng() + rng() + rng() - 1.5;
    const G = beatGrid(0.5), waveBeats = 2 * Math.max(1, Math.round(1.7 / (2 * G.step))), waves = n < 30 ? 2 : 4;   // waves an even number of beats apart, about 1.7 s
    const list = [];
    for (let i = 0; i < n; i++) {
      const late = rng() < 0.6 ? 0 : 1 + Math.floor(2 * rng());
      list.push({ dx: gauss() * 42 * sc, dz: gauss() * 30 * sc, t0: G.first + (Math.floor(rng() * waves) * waveBeats + late) * G.step + 0.18 * rng() * rng(), vy: 3.4 + 2.6 * rng(), ph: rng() * 6.283, drift: 9 + 5 * rng(), s: (0.34 + 0.2 * rng()) * big, side: rng() - 0.5, q: 0.4 + 0.6 * rng() });
    }
    const B = block(n * 2), LIFE = 27;
    return blockShow(B, (tPlain, moved, pinned) => {
      const t = G.clock(tPlain, pinned), sm = S.beatSmall;
      B.mesh.position.x = -moved;
      let any = false;
      list.forEach((o, k) => {
        const tau = t - o.t0, i = k * 2;
        if (tau < 0) { any = true; hide(B.packed, i); hide(B.packed, i + 1); return; }
        const sw = sm * o.q;                                      // its flame's answer to the hats
        const a = Math.min(1, tau / 0.6) * Math.min(1, Math.max(0, (LIFE - tau) / 5)) * (0.85 + 0.15 * Math.sin(7 * tau + o.ph));
        if (a <= 0) { hide(B.packed, i); hide(B.packed, i + 1); return; }
        any = true;
        const x = x0 + o.dx + o.drift * tau + 1.1 * Math.sin(0.6 * tau + o.ph) * Math.sqrt(tau), y = g + 1.6 + o.vy * tau * (1 - 0.011 * tau);
        const z = -(d0 + o.dz) - 2.2 * tau * o.side, s = o.s * (1 + 0.22 * sw);
        set(B.packed, i, x, y, z, 0.55 * s, 0.75 * s, 0.5 * s, 1.0, 0.66 + 0.12 * sw, 0.26 + 0.1 * sw, a);
        set(B.packed, i + 1, x, y - 0.2 * s, z + 0.3, 2.3 * s, 2.3 * s, 1.5 * s, 1.0, 0.5, 0.2, (0.2 + 0.3 * sw) * a);
      });
      touched(B.mesh, B.packed);
      return any && t < LIFE + 8;
    });
  }

  // 7. Kites: a festival's worth, each swinging through figures of eight on its string, tail after it.
  const KITE_COLS = [[0.8, 0.12, 0.1], [0.8, 0.66, 0.06], [0.1, 0.4, 0.75], [0.1, 0.6, 0.3], [0.78, 0.3, 0.6], [0.8, 0.8, 0.78], [0.78, 0.4, 0.06]];
  // (their tails flick with the hats; opt.n: two or three, spread across the window)
  function makeKites(rng, ctx, strength, opt = {}) {
    const few = opt.n > 0, n = few ? Math.max(1, Math.round(opt.n)) : 6 + Math.round(5 * rng()), from = S.travelled, per = 12, TAIL = 6;
    const list = [];
    for (let i = 0; i < n; i++) {
      const d = 55 + 170 * rng(), x = ctx.tanHalfH * d * (few ? 0.25 + (0.8 * (i + rng())) / n : 0.15 + 1.05 * rng());
      let b = pick(rng, KITE_COLS); const a = pick(rng, KITE_COLS); if (a === b) b = KITE_COLS[5];
      list.push({ d, x, g: ctx.terrain.height(from + x, d), h: 15 + 0.26 * d * (0.5 + 0.5 * rng()), s: 2.2 + d / 42, a, b, ph: rng() * 6.283, w: 0.5 + 0.4 * rng() });
    }
    const B = block(n * per);
    const at = (o, t) => { const p = o.w * t + o.ph, A = 0.26 * o.h; return [o.x + A * Math.sin(p) + 0.12 * o.h, o.g + o.h + 0.45 * A * Math.sin(2 * p)]; };
    return blockShow(B, (t, moved) => {
      B.mesh.position.x = -moved;
      let any = false;
      list.forEach((o, k) => {
        let i = k * per;
        const [x, y] = at(o, t), s = o.s, z = -o.d, fade = Math.min(1, t / 1.2), tilt = 0.45 * Math.cos(o.w * t + o.ph);
        const ux = -Math.sin(tilt), uy = Math.cos(tilt);         // the kite's own up
        set(B.packed, i++, x + ux * 0.2 * s, y + uy * 0.2 * s, z, 0.4 * s, 0.3 * s, 0.03, o.a[0], o.a[1], o.a[2], fade, tilt);
        set(B.packed, i++, x - ux * 0.32 * s, y - uy * 0.32 * s, z, 0.25 * s, 0.45 * s, 0.03, o.a[0] * 0.85, o.a[1] * 0.85, o.a[2] * 0.85, fade, tilt);
        set(B.packed, i++, x, y, z + 0.05, 0.42 * s, 0.07 * s, 0.03, o.b[0], o.b[1], o.b[2], fade, tilt);
        for (let j = 0; j < TAIL; j++) {                         // the tail follows where the kite has been
          const [px, py] = at(o, t - 0.16 * (j + 1)), c = j % 2 ? o.a : o.b;
          set(B.packed, i++, px - ux * (0.8 + 0.42 * j) * s * 0.6 + (x - px) * 0.3, py - (0.8 + 0.42 * j) * s, z, 0.07 * s, 0.2 * s, 0.03, c[0], c[1], c[2], fade, 0.5 * Math.sin(3 * t + j + o.ph) * (1 + 0.9 * S.beatSmall));
        }
        const gx = o.x + 0.02 * o.h, gy = o.g + 1.2;             // the string, to a hand on the ground
        for (let j = 0; j < 3; j++) {
          const f = (j + 0.5) / 3, len = Math.hypot(x - gx, y - gy);
          set(B.packed, i++, gx + (x - gx) * f, gy + (y - gy) * f * f, z, len / 6.5, Math.max(0.012, o.d * 0.0004), 0.012, 0.75, 0.75, 0.72, 0.55 * fade, Math.atan2((y - gy) * 2 * f, x - gx));
        }
        if (x - moved > -ctx.tanHalfH * o.d - 12) any = true;
      });
      touched(B.mesh, B.packed);
      return any && t < 40;
    });
  }

  // 8. A flurry carried past the glass on a gust: cherry petals, autumn leaves, a snow squall, a
  // cloud of butterflies. In the eye's frame and tagged SHARP: the wind is going nearly the train's
  // way, so the pieces drift back through the window slowly and are not smeared as the land is.
  const FLURRY = {
    petals: { n: 150, cols: [[0.8, 0.6, 0.66], [0.8, 0.7, 0.74], [0.78, 0.52, 0.6], [0.8, 0.78, 0.76]], size: [0.05, 0.09], v: [5, 11], fall: 0.5, spin: 5, near: 3, far: 40, top: 7, dur: 14 },
    leaves: { n: 280, cols: [[0.75, 0.3, 0.06], [0.7, 0.14, 0.05], [0.78, 0.6, 0.1], [0.45, 0.24, 0.08], [0.8, 0.45, 0.1]], size: [0.07, 0.13], v: [6, 14], fall: 0.9, spin: 7, near: 3, far: 45, top: 8, dur: 14 },
    snow: { n: 560, cols: [[0.8, 0.8, 0.8], [0.76, 0.78, 0.8]], size: [0.04, 0.08], v: [9, 18], fall: 1.6, spin: 0, near: 2.6, far: 60, top: 10, dur: 17, round: true },
    butterflies: { n: 80, cols: [[0.12, 0.4, 0.8], [0.8, 0.45, 0.05], [0.8, 0.72, 0.1], [0.8, 0.8, 0.78], [0.75, 0.2, 0.3]], size: [0.1, 0.17], v: [2.5, 6], fall: 0, spin: 0, near: 4, far: 30, top: 5.5, dur: 15, flap: true },
    // (the quiet ones, for ambient shows) dragonflies over wet country, hovering and darting on the
    // beat; thistledown floating; spindrift, fine snow blown along just above the ground; sea spray
    dragonflies: { n: 32, cols: [[0.12, 0.32, 0.72], [0.15, 0.5, 0.32], [0.72, 0.14, 0.08], [0.7, 0.45, 0.1], [0.1, 0.45, 0.6]], size: [0.03, 0.042], v: [0.6, 2], fall: 0, spin: 0, near: 2.8, far: 14, low: 0.4, top: 2.3, wob: 0.12, dur: 20, dart: true },
    thistledown: { n: 70, cols: [[0.8, 0.8, 0.78], [0.78, 0.78, 0.74], [0.8, 0.79, 0.72]], size: [0.025, 0.045], v: [2, 5], fall: -0.12, spin: 0, near: 3, far: 22, top: 6, dur: 18, round: true, alpha: 0.75 },
    spindrift: { n: 240, cols: [[0.8, 0.8, 0.8], [0.77, 0.78, 0.8]], size: [0.02, 0.035], v: [12, 22], fall: 0, spin: 0, near: 2.6, far: 30, low: 0.05, top: 1.0, wob: 0.1, dur: 14, round: true, streak: 3.5, alpha: 0.7, ground: true },
    spray: { n: 200, cols: [[0.8, 0.8, 0.8], [0.74, 0.77, 0.78], [0.8, 0.8, 0.78]], size: [0.018, 0.05], v: [13, 24], fall: 1.1, spin: 0, near: 3, far: 24, top: 4.5, dur: 9, round: true, streak: 2.6, alpha: 0.55, gusts: true },
  };
  // Each kick is a gust: the pieces are carried on a little faster for a moment and more of them are
  // let through (some are held back between kicks). The dragonflies dart on the beat instead: each
  // hovers, then darts to a new place on one of its own beats (every second to fourth). opt.n: the count.
  function makeFlurry(rng, ctx, strength, opt = {}) {
    const F = FLURRY[opt.style] || FLURRY.petals, n = opt.n > 0 ? Math.max(1, Math.round(opt.n)) : Math.round(F.n * (0.7 + 0.3 * Math.min(1, strength)));
    const per = F.dart ? 3 : 1, low = F.low ?? 0.3, span = F.top - low, wob = F.wob ?? 0.35, G = beatGrid(0.5);
    const list = [];
    for (let i = 0; i < n; i++) {
      const d = F.near + (F.far - F.near) * rng() * rng();        // most of them close to the glass
      list.push({
        d, u: rng(), y: low + span * rng(), v: F.v[0] + (F.v[1] - F.v[0]) * rng(), s: (F.size[0] + (F.size[1] - F.size[0]) * rng()) * (1 + d / 28), c: pick(rng, F.cols), ph: rng() * 6.283, gate: rng(),
        gk: 0.6 + 0.8 * rng(), gp: Math.floor(3 * rng()) * 2.1, g: F.ground ? ctx.terrain.height(S.travelled, d) : 0,
        every: (G.step < 0.4 ? 2 : 1) * (2 + Math.floor(3 * rng())), off: Math.floor(4 * rng()),
      });
    }
    const B = block(n * per);
    let gust = 0, lastT = 0;
    return blockShow(B, (t, moved, pinned) => {
      const bt = G.beats(G.clock(t, pinned)), kick = F.dart ? 0 : S.beatBig;
      // the gusts add up to a distance carried (held for a still there is none: the kick shows as more pieces, drawn out)
      if (pinned) gust = 0; else gust += Math.max(0, t - lastT) * kick * (F.v[0] + F.v[1]) * 0.35;
      lastT = t;
      const env = smooth01(t / 2.5) * smooth01((F.dur - t) / 3), thr = env * (F.dart ? 1 : 0.72 + 0.45 * kick);
      list.forEach((o, k) => {
        const i = k * per;
        if (o.gate > thr * (F.gusts ? smooth01(0.5 + 1.2 * Math.sin(1.1 * t + o.gp)) : 1)) { for (let j = 0; j < per; j++) hide(B.packed, i + j); return; }
        const W = ctx.tanHalfH * o.d * 1.12 + 1;
        const x = W * (1 - 2 * fract(o.u + (o.v * t + o.gk * gust) / (2 * W)));
        const y = o.g + low + (((o.y - low - F.fall * t) % span) + span) % span + wob * Math.sin(1.7 * t + o.ph) * (F.flap ? 2 : 1) + 0.12 * o.gk * kick;
        if (F.dart) {
          // a hover point near its home for each dart; it darts there in a sixth of a second
          const q = (bt + o.off) / o.every, m = Math.floor(q), since = (q - m) * o.every * G.step;
          const P = (mm) => [4.4 * (hash01(k, mm) - 0.5), 1.0 * (hash01(k + 0.37, mm) - 0.5)];
          const p0 = P(m - 1), p1 = P(m), e = smooth01(since / 0.16), dx = p1[0] - p0[0], dy = p1[1] - p0[1];
          const X = x + p0[0] + dx * e, Y = y + p0[1] + dy * e + 0.025 * Math.sin(17 * t + o.ph), dir = dx < 0 ? -1 : 1;
          const rot = Math.max(-0.4, Math.min(0.4, Math.atan(dy / (Math.abs(dx) + 0.5)))) * dir, len = o.s, th = Math.max(len * 0.17, o.d * 0.0011);
          const shim = 0.5 + 0.5 * Math.sin(41 * t + o.ph);
          set(B.packed, i, X, Y, -o.d, len * (1 + 0.5 * (e > 0 && e < 1 ? 1 : 0)), th, 0.02, o.c[0], o.c[1], o.c[2], 1, rot, SHARP);   // the body, drawn out while it darts
          set(B.packed, i + 1, X + dir * len * 0.95 * Math.cos(rot), Y + dir * len * 0.95 * Math.sin(rot), -o.d, th * 1.5, th * 1.5, 0.02, o.c[0] * 0.5, o.c[1] * 0.5, o.c[2] * 0.5, 1, 0, SHARP);   // the head
          set(B.packed, i + 2, X + dir * len * 0.35, Y + len * 0.24, -o.d, len * 0.75, len * 0.26, 0.02, 0.78, 0.8, 0.8, 0.2 + 0.16 * shim, rot, SHARP);   // the wings, a shimmer above it
          return;
        }
        const turn = F.spin ? Math.abs(Math.cos(F.spin * 0.5 * t + o.ph + 0.5 * o.gk * gust)) : 1;
        const sy = F.round ? o.s : F.flap ? o.s * (0.2 + 0.8 * Math.abs(Math.sin(9 * t + o.ph))) : o.s * 0.55 * (0.35 + 0.65 * turn);
        const sx = F.flap ? o.s * 0.6 : F.streak ? o.s * F.streak * (1 + 0.6 * kick) : o.s;
        const rot = F.spin ? F.spin * 0.3 * t + o.ph : F.streak ? Math.atan(F.fall / o.v) : 0;
        set(B.packed, i, x, y, -o.d, sx, sy, 0.02, o.c[0], o.c[1], o.c[2], F.alpha ?? 1, rot, SHARP);
      });
      touched(B.mesh, B.packed);
      return t < F.dur;
    });
  }

  // 9. Fireflies: a meadow of them beside the line for a few hundred metres, each blinking on its
  // own clock. Lights, set in the land; the train passes through them in ten seconds or so.
  // (each glints a little brighter with the hats.) Style 'sync': synchronous fireflies, the whole
  // meadow flashing together on the beat, each flash running through it from one place as a wave
  // within the beat, six beats of flashing and two dark, with a few out of step. opt.n: a small patch.
  function makeFireflies(rng, ctx, strength, opt = {}) {
    const few = opt.n > 0, sync = opt.style === 'sync';
    const n = few ? Math.max(1, Math.round(opt.n)) : Math.round(900 + 400 * Math.min(1, strength)), from = S.travelled;
    const span = few ? 30 + 0.4 * n + 40 * rng() : 420 + 160 * rng();
    const G = beatGrid(0.55), ox = span * (0.2 + 0.3 * rng()), od = 60;   // (where each flash starts from)
    const list = [];
    for (let i = 0; i < n; i++) {
      const d = few ? 25 + 70 * rng() * rng() : 30 + 260 * rng() * rng(), x = ctx.tanHalfH * d * (few ? 0.6 : 0.2) + span * rng();
      const o = { d, x, y: ctx.terrain.height(from + x, d) + 0.4 + 3.4 * rng() * rng(), s: 0.2 * (1 + d / 60), ph: rng() * 6.283, w: 0.8 + 1.2 * rng(), rogue: rng() < 0.1 };
      o.lag = Math.min(0.7, Math.hypot(x - ctx.tanHalfH * d * 0.2 - ox, d - od) / 500) * G.step;   // when the wave reaches it, within the beat
      list.push(o);
    }
    const B = block(n);
    return blockShow(B, (t, moved, pinned) => {
      B.mesh.position.x = -moved;
      const env = Math.min(1, t / 1.5), bt = G.beats(G.clock(t, pinned)), glint = 0.85 + 0.3 * S.beatSmall;
      list.forEach((o, i) => {
        let a;
        if (sync && !o.rogue) {
          // the time since the wave last reached it, on a beat that flashes (the last two of each eight are dark)
          const at = bt * G.step - o.lag, k = Math.floor(at / G.step), age = at - k * G.step, lit = ((k % 8) + 8) % 8 < 6 && k >= 0;
          a = lit ? env * Math.exp(-age / 0.13) * Math.min(1, age / 0.03) * (0.75 + 0.35 * S.beat) : 0;
        } else { const blink = 0.5 + 0.5 * Math.sin(o.w * t + o.ph); a = env * blink * blink * glint; }
        if (a < 0.02) { hide(B.packed, i); return; }
        set(B.packed, i, o.x + 0.6 * Math.sin(0.5 * t + o.ph), o.y + 0.4 * Math.sin(0.37 * t + 2 * o.ph), -o.d, o.s, o.s, o.s, 0.78, 1.0, 0.3, Math.min(1, a), 0, SHARP);   // (sharp: a smeared firefly is a dim dash)
      });
      touched(B.mesh, B.packed);
      return moved < span + 160 && t < 45;
    });
  }

  // 10. A herd at the gallop beside the train, going its way a little slower than it, so the train
  // draws past them over twenty seconds. Larger than life and SHARP (they barely move in the
  // window). Each is a body, neck, head, tail and four legs of two bones each, moved by a gait
  // (shows/gait.js): each foot is planted and carried back under the body at the ground's speed,
  // then lifted and swung forward, the far pair darker and behind.
  // hz: strides a second at the gallop (locked to the beat where there is a tempo: see perBeat).
  // bound: leaps rather than gallops (deer); run: its gallop, where not a horse's (the hinds
  // together, then stretched out in the air: gazelles, vicunas); leg: legs that long; hump, pace
  // (both legs of a side together): a camel, which paces rather than gallops.
  const HERDS = {
    horses: { cols: [[0.2, 0.12, 0.08], [0.1, 0.08, 0.07], [0.42, 0.36, 0.3], [0.27, 0.15, 0.09], [0.6, 0.58, 0.55]], s: 1.7, neck: 0.75, tail: 1, hz: 2.15 },
    vicunas: { cols: [[0.62, 0.42, 0.22], [0.66, 0.48, 0.27]], s: 1.5, neck: 1.15, belly: [0.78, 0.74, 0.66], hz: 2.15, run: 'rotary' },
    gazelles: { cols: [[0.66, 0.48, 0.28], [0.6, 0.42, 0.24]], s: 1.4, neck: 0.8, belly: [0.8, 0.78, 0.72], hz: 2.15, run: 'rotary' },
    reindeer: { cols: [[0.36, 0.3, 0.26], [0.45, 0.4, 0.36], [0.3, 0.25, 0.22]], s: 1.7, neck: 0.7, belly: [0.7, 0.7, 0.68], antler: 1, hz: 2.15 },
    deer: { cols: [[0.46, 0.3, 0.17], [0.5, 0.34, 0.2], [0.42, 0.27, 0.16]], s: 1.3, neck: 0.85, belly: [0.72, 0.66, 0.58], hz: 1.6, bound: 1, slow: 0.7 },
    mustangs: { cols: [[0.55, 0.4, 0.24], [0.33, 0.19, 0.1], [0.66, 0.6, 0.52], [0.12, 0.09, 0.07], [0.5, 0.28, 0.14]], s: 1.6, neck: 0.75, tail: 1, hz: 2.15, dust: [0.8, 0.66, 0.5] },
    camels: { cols: [[0.5, 0.36, 0.22], [0.44, 0.31, 0.19], [0.56, 0.42, 0.27]], s: 1.5, neck: 1, hump: 1, tail: 1, leg: 1.45, hz: 1.6, pace: 1, slow: 0.8, dust: [0.74, 0.6, 0.42] },
  };
  // Where there is a tempo the gallop (or the bound) keeps it, the herd roughly together, so the
  // hooves come down on the beat; and each kick throws up dust behind them. opt.n: two to four.
  function makeHerd(rng, ctx, strength, opt = {}) {
    const K = HERDS[opt.style] || HERDS.horses, few = opt.n > 0, n = few ? Math.max(1, Math.round(opt.n)) : Math.round(9 + 9 * Math.min(1, strength) * rng()), per = 18, from = S.travelled;
    const v0 = Math.max(9, Math.min(24, 0.8 * S.speed)) * (K.slow || 1), d0 = 30 + 14 * rng(), G = beatGrid(1 / K.hz), r = G.len ? perBeat(G, K.hz) : 1;
    const pal = ctx.biome.palette || {}, gc = K.dust || pal.ground || [0.55, 0.48, 0.36], dust = gc.map((v, j) => Math.min(0.8, 0.5 * v + 0.5 * [0.75, 0.68, 0.55][j] + (K.dust ? 0 : 0.05)));
    const list = [];
    for (let i = 0; i < n; i++) {
      const d = d0 + (few ? 14 : 34) * rng();
      list.push({ d, x: ctx.tanHalfH * d + 6 + Math.min(70, 14 * n) * rng(), v: v0 * (0.95 + 0.1 * rng()), s: K.s * 1.25 * (0.9 + 0.2 * rng()) * (1 + d / 200), c: pick(rng, K.cols), ph: G.len ? (rng() - 0.5) * (K.bound ? 0.6 : 1.2) : rng() * 6.283 });
    }
    const B = block(n * per), L = K.leg || 1, hip = 0.18 + 0.84 * L;   // (the body's height over the ground, in sizes)
    // The legs: hips a little way up inside the body, H over the ground. The stride's length is the
    // ground an animal covers in one (its speed over the strides a second), so its feet do not skate;
    // at the gallop's speed each foot is down for about a fifth of it. Below a gallop's speed (the
    // train only pulling away when they set off) they canter.
    const HIP = -0.14, H = hip + HIP, hz = G.len ? r / G.step : K.hz, ft = {}, bn = [];
    for (const o of list) {
      const len = o.v / (hz * o.s);
      o.St = stride(GAITS[K.bound ? 'bound' : K.pace ? 'pace' : len * hz < 4.2 ? 'canter' : K.run || 'gallop'], len, 1.05 * H, 0.14);
    }
    return blockShow(B, (tPlain, moved, pinned) => {
      const t = tPlain, bt = G.beats(G.clock(tPlain, pinned)), kick = S.beatBig;
      B.mesh.position.x = -moved;
      let any = false;
      list.forEach((o, k) => {
        let i = k * per;
        const s = o.s, X = o.x + o.v * t, z = -o.d, c = o.c, w = (G.len ? 6.283 * r * bt : 6.283 * K.hz * t) + o.ph;
        const gy = ctx.terrain.height(from + X, o.d), fade = Math.min(1, t / 1.2);
        // the stride's phase (its heaviest footfall on the beat), and the body's rise and tilt with it:
        // a bound is in the air for most of the stride, nose up as it leaves the ground, down as it lands
        const Gt = o.St.G, p = fract(w / 6.283 + Gt.beat), rise = H * Gt.bob(p) * (K.bound ? 1 : 1 + 0.5 * kick), pitch = Gt.pitch(p);
        const y = gy + (hip + rise) * s;
        const P = (dx, dy, sx, sy, col, rot = 0) => set(B.packed, i++, X + dx * s, y + dy * s, z, sx * s, sy * s, 0.2 * s, col[0], col[1], col[2], fade, rot, SHARP);
        const dark = [c[0] * 0.7, c[1] * 0.7, c[2] * 0.7];
        // the legs, the far pair first: thigh and shin from hip to foot, the fore knee bent forward
        // as the leg swings, the hock back; a foot in the air comes up with the body
        const bone = (x1, y1, x2, y2, wd, k, dz) => {
          const dx = x2 - x1, dy = y2 - y1;
          set(B.packed, i++, X + ((x1 + x2) / 2) * s, y + ((y1 + y2) / 2) * s, z + dz * s, (0.3 * Math.hypot(dx, dy) + 0.3 * wd) * s, wd * s, 0.05 * s, c[0] * k, c[1] * k, c[2] * k, fade, Math.atan2(dy, dx), SHARP);
        };
        for (const j of [2, 3, 0, 1]) {
          const fore = j % 2, far = j > 1, hx = (fore ? 0.4 : -0.46) + (far ? 0.06 : 0), hy = HIP + hx * pitch;
          foot(o.St, j, p, ft);
          const fy = -hip - rise + H * ft.y + (1 - ft.down) * Math.max(0, 0.85 * rise);
          if (fore) bones(hx, hy, hx + 0.04 + ft.x, fy, 0.505 * H, 0.505 * H, 1, 0.1, ft.down, bn);
          else bones(hx, hy, hx - 0.02 + ft.x, fy, 0.6 * H, 0.5 * H, -1, 0, 0, bn);
          const dz = far ? -0.25 : 0.25, k = far ? 0.5 : 0.82;
          bone(hx, hy, bn[0], bn[1], fore ? 0.05 : 0.06, k, dz); bone(bn[0], bn[1], bn[2], bn[3], 0.032, k * 0.78, dz);
        }
        P(0, 0, 0.6, K.hump ? 0.22 : 0.27, c, pitch);                                  // the body
        if (K.belly) P(-0.05, -0.16, 0.42, 0.1, K.belly, pitch); else P(-0.35, 0.03 - 0.35 * pitch, 0.3, K.hump ? 0.2 : 0.26, c);   // a pale belly, or the quarters
        if (K.hump) {                                                                  // the hump, and a neck that dips forward and rises to the head
          const nod = 0.03 * Math.sin(2 * w);
          P(-0.02, 0.3, 0.3, 0.25, c);
          P(0.66, 0.02, 0.3, 0.1, c, -0.55);
          P(0.98, 0.32 + nod, 0.08, 0.26, c, -0.25);
          P(1.12, 0.6 + nod, 0.17, 0.08, dark, -0.15);
        } else {
          P(0.62, 0.3 * K.neck + pitch, 0.3 * K.neck, 0.12, c, 0.95);                 // the neck
          P(0.86, 0.58 * K.neck + 0.02 * Math.sin(w) + 1.4 * pitch, 0.17, 0.085, dark, -0.35);   // the head
        }
        if (K.antler) P(0.8, 0.58 * K.neck + 0.22 + 1.4 * pitch, 0.03, 0.2, [0.5, 0.45, 0.38], 0.3);
        else if (K.tail) P(-0.72, 0.02 - 0.6 * pitch, 0.22, 0.055, dark, -0.5 + 0.2 * Math.sin(w));
        else P(-0.62, 0.1 - 0.6 * pitch, 0.06, 0.06, [0.8, 0.8, 0.78]);   // a white scut
        // the dust a kick throws up behind it, spreading and thinning as the pulse dies away
        if (kick > 0.05 && !K.bound) {
          const g = 1 - kick;
          set(B.packed, i++, X - 0.6 * s - 0.6 * s * g, gy + (0.25 + 0.35 * g) * s, z - 0.2, (0.35 + 0.55 * g) * s, (0.22 + 0.3 * g) * s, 0.3 * s, ...dust, 0.55 * kick * fade, 0, SHARP);
          set(B.packed, i++, X - 1.2 * s - 0.9 * s * g, gy + (0.18 + 0.2 * g) * s, z + 0.2, (0.45 + 0.7 * g) * s, (0.2 + 0.25 * g) * s, 0.3 * s, ...dust, 0.38 * kick * fade, 0, SHARP);
        }
        while (i < (k + 1) * per) hide(B.packed, i++);
        if (X - moved > -ctx.tanHalfH * o.d - 8) any = true;
      });
      touched(B.mesh, B.packed);
      return any && t < 50;
    });
  }

  // 11. A skein: geese (or cranes) in a V crossing the country the train's way, each wing a beat
  // behind the bird ahead.
  // hz: wingbeats a second (locked to the beat where there is a tempo); size: against a goose's;
  // tip: the wingtips' colour; glide: flaps for that many wingbeats, then glides as long (pelicans).
  const SKEINS = {
    geese: { c: [0.3, 0.27, 0.22], head: [0.08, 0.08, 0.08], hz: 2.15 },
    cranes: { c: [0.8, 0.8, 0.78], head: [0.1, 0.1, 0.1], hz: 1.8 },
    swans: { c: [0.8, 0.8, 0.78], head: [0.8, 0.8, 0.78], tip: [0.78, 0.78, 0.76], hz: 1.7, size: 1.2 },
    pelicans: { c: [0.78, 0.77, 0.72], head: [0.78, 0.74, 0.6], tip: [0.1, 0.1, 0.1], hz: 1.4, size: 1.25, glide: 4 },
  };
  // Where there is a tempo the wings keep it, a stroke a beat (or two, or one to two beats), still each
  // a little behind the bird ahead. opt.n: a small skein (an odd number, so the V is whole).
  function makeSkein(rng, ctx, strength, opt = {}) {
    const K = SKEINS[opt.style] || SKEINS.geese, n = opt.n > 0 ? 2 * Math.floor(Math.max(1, opt.n) / 2) + 1 : 2 * Math.round(10 + 10 * Math.min(1, strength) * rng()) + 1, per = 5;
    const d = 70 + 110 * rng(), s = 1.9 * (K.size || 1) * (1 + d / 300), v = Math.max(9, 0.62 * S.speed), y0 = CAMERA_HEIGHT + d * (0.16 + 0.2 * rng());
    const x0 = ctx.tanHalfH * d + 4 + ((n - 1) / 2) * 2.9 * s, climb = (rng() - 0.5) * 0.6;   // the whole V starts beyond the window's edge
    const G = beatGrid(1 / K.hz), r = G.len ? perBeat(G, K.hz) : 1, tip = K.tip || K.head.map((c) => c + 0.1);
    const B = block(n * per);
    return blockShow(B, (tPlain, moved, pinned) => {
      const t = tPlain, beats = (G.len ? r * G.beats(G.clock(tPlain, pinned)) : K.hz * t);   // wingbeats so far
      B.mesh.position.x = -moved;
      const fade = Math.min(1, t / 1.5);
      let any = false;
      for (let k = 0; k < n; k++) {
        let i = k * per;
        const back = Math.ceil(k / 2), side = k % 2 ? 1 : -1;
        // (the leader is the furthest along; the V opens behind it)
        const bx = x0 + v * t - back * 2.9 * s, y = y0 + climb * t + back * 0.2 + 0.35 * Math.sin(1.3 * t + back), z = -(d + side * back * 1.7 * s);
        const wb = beats - 0.08 * back, gliding = K.glide && Math.floor(wb / K.glide) % 2 === 1;
        const ang = gliding ? 0.06 : 0.6 * Math.sin(6.283 * wb), thin = Math.max(0.05 * s, d * 0.0011), L = 0.62 * s;
        set(B.packed, i++, bx, y, z, 0.22 * s, Math.max(0.07 * s, thin), 0.06, K.c[0], K.c[1], K.c[2], fade);
        set(B.packed, i++, bx + 0.3 * s, y + 0.02 * s, z, 0.16 * s, thin, 0.05, K.head[0], K.head[1], K.head[2], fade);   // the long neck
        // (seen from the side a wing is a stroke that rises and falls from the body: the near one, and the far one a little behind it)
        for (const sd of [0, 1]) set(B.packed, i++, bx - sd * 0.08 * s - (gliding ? 0.1 * s : 0), y + Math.sin(ang) * L * 0.5, z - sd * 0.3, (gliding ? 0.28 : 0.1) * s, Math.abs(Math.sin(ang)) * L * 0.5 + thin, 0.04, K.c[0] * (0.8 - 0.15 * sd), K.c[1] * (0.8 - 0.15 * sd), K.c[2] * (0.8 - 0.15 * sd), fade);
        set(B.packed, i++, bx - 0.05 * s, y + Math.sin(ang) * L * 0.9, z, 0.13 * s, thin, 0.04, tip[0], tip[1], tip[2], fade, 0);   // the wingtips
        if (bx - moved > -ctx.tanHalfH * d - 6) any = true;
      }
      touched(B.mesh, B.packed);
      return any && t < 60;
    });
  }

  // 12. Lightning: two to four strikes in the distance, each a jagged bolt with a branch or two that
  // flickers and dies, a glow in the cloud it came from, and the whole land lit for an instant
  // (look().flash, which the engine adds to the light).
  // The strikes land on the music: each is due on a beat (an even number of beats after the last,
  // where there is a tempo) and, as the show runs, waits from a little before that for a kick to
  // land on, firing on the beat anyway if none comes. Its after-flickers relight with the hats.
  function makeLightning(rng, ctx, strength) {
    const nS = 2 + Math.round(2 * rng() * Math.min(1, strength)), from = S.travelled, SEG = 13;
    const G = beatGrid(0.5), kicks = kickLog(1);
    const strikes = [];
    let at = G.len ? G.next(0.25) : 0.25, total = 0;
    for (let k = 0; k < nS; k++) {
      const d = 1200 + 2600 * rng(), x = ctx.tanHalfH * d * (-0.45 + 1.3 * rng()), g = ctx.terrain.height(from + x, d);
      const top = g + Math.min(0.5 * d, 480 + 0.22 * d), H = top - g, pts = [[x, top]];
      for (let j = 1; j <= SEG; j++) pts.push([pts[j - 1][0] + (rng() - 0.5) * 0.13 * H, top - (H * j) / SEG]);
      const segs = [];
      for (let j = 0; j < SEG; j++) segs.push([pts[j], pts[j + 1], 1]);
      for (let b = 0; b < 2; b++) {                              // branches that fade out before the ground
        let p = pts[3 + Math.floor(rng() * 6)]; const lean = (rng() < 0.5 ? -1 : 1) * (0.5 + 0.5 * rng());
        for (let j = 0; j < 4; j++) { const q = [p[0] + lean * 0.07 * H + (rng() - 0.5) * 0.05 * H, p[1] - 0.06 * H]; segs.push([p, q, 0.6 - 0.12 * j]); p = q; }
      }
      strikes.push({ due: at, at: at, d, x, g, top, segs, base: total, fired: false });
      total += segs.length + 2;
      const gap = 0.9 + 2.2 * rng();
      at += G.len ? 2 * G.step * Math.max(1, Math.round(gap / (2 * G.step))) : gap;
    }
    const B = block(total);
    const level = (ta) => (ta < 0 ? 0 : Math.max(Math.exp(-ta / 0.05), ta > 0.13 ? 0.8 * Math.exp(-(ta - 0.13) / 0.06) : 0, ta > 0.32 ? 0.6 * Math.exp(-(ta - 0.32) / 0.12) : 0));
    let flash = 0, lastAt = -9;
    return blockShow(B, (tPlain, moved, pinned) => {
      const t = G.clock(tPlain, pinned), ks = kicks.watch(t, pinned), kicked = !pinned && ks.length && ks[ks.length - 1] === t;
      B.mesh.position.x = -moved;
      flash = 0;
      for (const st of strikes) {
        // held for a still it strikes when due; running, on the first kick from a little before then
        // (and well clear of the last strike), or on the beat it was due on plus one if none comes
        if (pinned) st.at = st.due;
        else if (!st.fired) {
          const open = Math.max(st.due - Math.min(0.6, 1.5 * G.step), lastAt + 0.6);
          if (t >= open && (kicked || t >= st.due + G.step)) { st.fired = true; st.at = t; lastAt = t; }
          else st.at = Math.max(t + 0.01, st.due);           // (not yet)
        }
        const ta = t - st.at;
        // the after-flickers: the bolt relit by the hats for a second and a half after it struck
        const I = Math.max(level(ta), ta > 0.45 && ta < 2 ? 0.55 * S.beatSmall * Math.exp(-(ta - 0.45) / 0.6) : 0), px = st.d * 0.0021;
        let i = st.base;
        flash = Math.max(flash, I * (1 - st.d / 6500));
        for (const [p, q, w] of st.segs) {
          if (I < 0.02) { hide(B.packed, i++); continue; }
          set(B.packed, i++, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, -st.d, Math.hypot(q[0] - p[0], q[1] - p[1]) * 0.56, px * (1.2 + 1.8 * w), px, 0.9, 0.95, 1.0, Math.min(1, I * w * 1.4), Math.atan2(q[1] - p[1], q[0] - p[0]));
        }
        if (I < 0.01) { hide(B.packed, i++); hide(B.packed, i++); continue; }
        set(B.packed, i++, st.x, st.top, -st.d - 5, 0.3 * st.d, 0.12 * st.d, 0.1 * st.d, 0.8, 0.85, 1.0, 0.4 * I);          // the cloud lit from inside
        set(B.packed, i++, st.x, st.g + 0.03 * st.d, -st.d + 5, 0.1 * st.d, 0.05 * st.d, 0.05 * st.d, 0.9, 0.92, 1.0, 0.3 * I);   // and the ground where it lands
      }
      touched(B.mesh, B.packed);
      return t < strikes[strikes.length - 1].at + 2;
    }, { look: () => ({ flash }) });
  }

  // 13. The aurora: three curtains of rays hung across the northern sky, green below and violet at
  // the top, rippling. In the eye's frame (it is far too distant to slide), and made of lights.
  // It surges with the music: brighter and taller with the melody (S.mid) and the loudness (S.energy),
  // and on each kick a bright ripple runs along the curtains from the left, lifting the rays it passes.
  function makeAurora(rng, ctx) {
    const CUR = 3, RAYS = 70, DUR = 30, W = ctx.tanHalfH * 2.5;
    const curtains = [];
    for (let c = 0; c < CUR; c++) curtains.push({ D: 7000 + 1400 * c + 600 * rng(), yb: 0.15 + 0.045 * c + 0.03 * rng(), hh: 0.11 + 0.1 * rng(), ph: rng() * 6.283, w: 2.5 + 2 * rng() });
    const B = block(CUR * RAYS * 2), kicks = kickLog(3);
    let mid = 0, en = 0.5, lastT = 0;
    return blockShow(B, (t, moved, pinned) => {
      const env = smooth01(t / 4) * smooth01((DUR - t) / 5), ks = kicks.watch(t, pinned);
      // (the melody and the loudness eased a little, so it swells rather than twitches)
      const k = pinned ? 1 : Math.min(1, Math.max(0, t - lastT) * 4); lastT = t;
      mid += (Math.min(1, Math.max(0, S.mid || 0)) - mid) * k; en += (Math.min(1, Math.max(0, S.energy ?? 0.5)) - en) * k;
      const surge = 0.8 + 0.4 * en + 0.9 * mid, tall = 1 + 0.12 * (en - 0.5) + 0.35 * mid;
      let i = 0;
      for (let c = 0; c < CUR; c++) {
        const cu = curtains[c];
        for (let r = 0; r < RAYS; r++) {
          const u = r / (RAYS - 1), D = cu.D + 900 * Math.sin(cu.w * u + cu.ph + 0.05 * t);
          // the kicks' ripples: a bright band crossing the window from left to right in about a second
          let rip = 0;
          for (const kt of ks) { const age = t - kt - 0.04 * c; if (age > 0 && age < 2.4) { const du = u - (0.22 + 0.3 * age); rip = Math.max(rip, Math.exp(-(du * du) / 0.0018) * Math.exp(-age / 0.9)); } }
          const x = (u - 0.5) * W * D + 0.012 * D * Math.sin(0.2 * t + 5 * u + cu.ph), sp = (W * D) / RAYS;
          const hh = cu.hh * D * (0.7 + 0.3 * Math.sin(7 * u + cu.ph + 0.13 * t)) * tall * (1 + 0.25 * rip), yb = cu.yb * D + 0.02 * D * Math.sin(cu.w * u + cu.ph);
          const a = env * Math.min(0.9, 0.3 * (0.5 + 0.5 * Math.sin(1.1 * t - 9 * u + cu.ph)) * (0.55 + 0.45 * Math.sin(0.37 * t + 23 * u)) * surge + 0.45 * rip);
          set(B.packed, i++, x, yb + 0.42 * hh, -D, sp * 0.5, hh * 0.42, sp * 0.3, 0.25 + 0.4 * rip, 1.0, 0.5 + 0.3 * rip, Math.max(0, a));
          set(B.packed, i++, x, yb + 0.95 * hh, -D, sp * 0.5, hh * 0.3, sp * 0.3, 0.7, 0.4, 1.0, Math.max(0, a * 0.55));
        }
      }
      touched(B.mesh, B.packed);
      return t < DUR;
    });
  }

  // 14. A drone show over the city: a hundred and sixty lights lift off, draw three or four figures
  // in the sky one after another (a ring, a heart, a star, a spiral, a face), and scatter.
  const DRONE_COLS = [[1.0, 0.25, 0.3], [0.3, 0.8, 1.0], [1.0, 0.85, 0.3], [0.5, 1.0, 0.55], [0.85, 0.45, 1.0], [1.0, 1.0, 1.0]];
  function droneFigure(kind, N) {
    const pts = [];
    const poly = (vs) => {                                       // N points spread evenly round a closed polygon
      const lens = vs.map((v, i) => Math.hypot(vs[(i + 1) % vs.length][0] - v[0], vs[(i + 1) % vs.length][1] - v[1])), tot = lens.reduce((a, b) => a + b, 0);
      for (let i = 0; i < N; i++) {
        let s = ((i + 0.5) / N) * tot, k = 0;
        while (s > lens[k]) { s -= lens[k]; k++; }
        const a = vs[k], b = vs[(k + 1) % vs.length], f = s / lens[k];
        pts.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
      }
    };
    if (kind === 'heart') for (let i = 0; i < N; i++) { const a = (i / N) * 6.283, s = Math.sin(a); pts.push([s * s * s, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16 + 0.1]); }
    else if (kind === 'star') poly(Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * 6.283 + 1.5708, r = i % 2 ? 0.42 : 1; return [r * Math.cos(a), r * Math.sin(a)]; }));
    else if (kind === 'spiral') for (let i = 0; i < N; i++) { const r = 0.12 + 0.88 * (i / N), a = i * 0.33; pts.push([r * Math.cos(a), r * Math.sin(a)]); }
    else if (kind === 'face') for (let i = 0; i < N; i++) {
      const f = i / N;
      if (f < 0.6) { const a = (f / 0.6) * 6.283; pts.push([Math.cos(a), Math.sin(a)]); }
      else if (f < 0.72) { const a = ((f - 0.6) / 0.12) * 6.283; pts.push([-0.38 + 0.12 * Math.cos(a), 0.32 + 0.12 * Math.sin(a)]); }
      else if (f < 0.84) { const a = ((f - 0.72) / 0.12) * 6.283; pts.push([0.38 + 0.12 * Math.cos(a), 0.32 + 0.12 * Math.sin(a)]); }
      else { const a = 3.6 + ((f - 0.84) / 0.16) * 2.2; pts.push([0.58 * Math.cos(a), 0.58 * Math.sin(a)]); }
    }
    else for (let i = 0; i < N; i++) { const a = (i / N) * 6.283, r = i % 2 ? 1 : 0.8; pts.push([r * Math.cos(a), r * Math.sin(a)]); }   // a double ring
    return pts;
  }
  // On the music: the show keeps bars (four beats; a stand-in two seconds without a tempo). It is up
  // and the first figure drawn on a bar, and each change of figure begins on one. While a figure holds
  // its colour steps to a second one and back on each bar; every light swells with the kick, and on
  // the hats a bright ripple runs round the figure, once round a bar.
  function makeDrones(rng, ctx) {
    const N = 160, D = 450 + 400 * rng(), R = 0.19 * D, cy = CAMERA_HEIGHT + 0.3 * D, x0 = ctx.tanHalfH * D * 0.7, from = S.travelled;
    const g = ctx.terrain.height(from + x0, D), px = D * 0.0021;
    const kinds = ['ring', 'heart', 'star', 'spiral', 'face'].sort(() => rng() - 0.5).slice(0, 3 + Math.floor(rng() * 2));
    const figs = kinds.map((k) => droneFigure(k, N)), cols = kinds.map(() => pick(rng, DRONE_COLS));
    const alts = cols.map((c) => { let a = pick(rng, DRONE_COLS); if (a === c) a = DRONE_COLS[5]; return a; });
    const ground = Array.from({ length: N }, () => [(rng() - 0.5) * 1.2, rng() * 0.05, rng()]);
    const G = beatGrid(0.5);
    let bar = 4 * G.step; while (bar < 1.2) bar *= 2;
    const RISE = G.first + bar * Math.max(1, Math.ceil((3 - G.first) / bar)), MORPH = bar * Math.max(1, Math.round(1.7 / bar));
    const STEP = MORPH + bar * Math.max(1, Math.round(3.4 / bar)), HOLD = STEP - MORPH, END = RISE + figs.length * STEP;
    const mix = (p, q, e) => [p[0] + (q[0] - p[0]) * e, p[1] + (q[1] - p[1]) * e, p[2] + (q[2] - p[2]) * e];
    const B = block(N);
    return blockShow(B, (tPlain, moved, pinned) => {
      const t = G.clock(tPlain, pinned);
      B.mesh.position.x = -moved;
      const drift = 9 * t, big = S.beatBig, head = fract((t - G.first) / bar), small = S.beatSmall;
      for (let i = 0; i < N; i++) {
        const lag = ground[i][2] * 0.8;
        let x, y, c;
        const k = Math.floor(Math.max(0, t - RISE) / STEP), kk = Math.min(figs.length - 1, k), into = t - RISE - k * STEP;
        const P = (f) => [x0 + drift + figs[f][i][0] * R, cy + figs[f][i][1] * R];
        if (t < RISE) {
          const e = smooth01((t - lag) / (RISE - 0.8)), p = P(0);
          x = x0 + drift + ground[i][0] * R * (1 - e) + (p[0] - x0 - drift) * e; y = g + 2 + (p[1] - g - 2) * e; c = cols[0];
        } else if (k >= figs.length) {
          const e = smooth01((t - END - lag) / 2.5), p = P(figs.length - 1);
          x = p[0] + ground[i][0] * R * e; y = p[1] - (p[1] - g) * e * e; c = cols[figs.length - 1];
        } else if (into > HOLD && kk + 1 < figs.length) {
          const e = smooth01((into - HOLD - lag * 0.6) / (MORPH - 0.5)), p = P(kk), q = P(kk + 1);
          x = p[0] + (q[0] - p[0]) * e; y = p[1] + (q[1] - p[1]) * e;
          const held = Math.round(HOLD / bar) % 2 ? cols[kk] : alts[kk];   // (the colour of its last bar held)
          c = mix(held, cols[kk + 1], e);
        } else {
          const p = P(kk); x = p[0]; y = p[1];
          c = Math.floor(Math.max(0, into) / bar + 1e-6) % 2 && into < HOLD ? alts[kk] : cols[kk];   // stepping on the bar
        }
        // the kick's swell, and the hats' ripple round the figure (its order is round the outline)
        let dh = Math.abs(i / N - head); dh = Math.min(dh, 1 - dh);
        const rip = small * Math.exp(-(dh * dh) / 0.004), wh = 0.35 * big + 0.75 * rip;
        c = mix(c, [1, 1, 1], Math.min(1, wh));
        const m = Math.max(c[0], c[1], c[2]); c = [c[0] / m, c[1] / m, c[2] / m];   // (it stays a light through the change)
        const a = Math.min(1, t / 1) * Math.min(1, Math.max(0, (END + 3.2 - t) / 1.2)), sz = px * 1.5 * (1 + 0.8 * big + 0.7 * rip);
        set(B.packed, i, x, y, -D, sz, sz, px, c[0], c[1], c[2], a);
      }
      touched(B.mesh, B.packed);
      return t < END + 3.4;
    });
  }

  // 15. An airliner low on its approach, crossing the window: landing lamps, the red and green of
  // its wingtips, a row of cabin windows, the beacon and the strobes. In the eye's frame.
  function makeAircraft(rng, ctx) {
    const D = 900 + 900 * rng(), dir = rng() < 0.5 ? 1 : -1, T = 15 + 5 * rng(), W = ctx.tanHalfH * D * 1.2, s = D / 520, px = D * 0.0021;
    const y0 = CAMERA_HEIGHT + D * (0.2 + 0.1 * rng()), sink = D * 0.004 * (rng() < 0.6 ? -1 : 1), WIN = 14;
    const B = block(8 + WIN);
    return blockShow(B, (t) => {
      const x = dir * (W - (2 * W * t) / T), y = y0 + sink * t, z = -D;
      const a = Math.min(1, t / 1.2) * Math.min(1, Math.max(0, T - t));
      let i = 0;
      set(B.packed, i++, x, y, z, 19 * s, 2.1 * s, 2 * s, 0.07, 0.075, 0.09, 0.9 * a);                                   // the fuselage, a darker shape on the night
      set(B.packed, i++, x - dir * 16 * s, y + 3.5 * s, z, 3 * s, 3.5 * s, 0.5 * s, 0.07, 0.075, 0.09, 0.9 * a);              // the fin
      for (let k = 0; k < WIN; k++) set(B.packed, i++, x + (k - WIN / 2 + 1.5) * 2.2 * s * 1, y + 0.5 * s, z + 2, px * 0.9, px * 0.7, px, 1.0, 0.88, 0.62, 0.8 * a);
      set(B.packed, i++, x + dir * 6 * s, y - 2.2 * s, z + 3, px * 2.6, px * 2.6, px, 1.0, 0.98, 0.92, a);                       // landing lamps
      set(B.packed, i++, x + dir * 2 * s, y - 2.4 * s, z + 3, px * 2.2, px * 2.2, px, 1.0, 0.98, 0.92, a);
      set(B.packed, i++, x - dir * 3 * s, y - 0.6 * s, z + 18 * s, px * 1.5, px * 1.5, px, 1.0, 0.12, 0.1, a);                    // port: red (the near wing or the far one)
      set(B.packed, i++, x - dir * 3 * s, y - 0.2 * s, z - 18 * s, px * 1.5, px * 1.5, px, 0.15, 1.0, 0.3, a);                    // starboard: green
      set(B.packed, i++, x, y - 2.4 * s, z + 1, px * 2, px * 2, px, 1.0, 0.15, 0.1, (t % 1.1) < 0.12 ? a : 0);                     // the beacon
      const strobe = (t % 1.3) < 0.06 || ((t % 1.3) > 0.16 && (t % 1.3) < 0.22) ? a : 0;
      set(B.packed, i++, x - dir * 17 * s, y + 1 * s, z, px * 2.4, px * 2.4, px, 1.0, 1.0, 1.0, strobe);                           // the tail strobe
      touched(B.mesh, B.packed);
      return t < T;
    });
  }

  // 16. A sandstorm (a white dust storm on the salt): the air closes in over five seconds, sand
  // streams past the glass and rolls across the middle distance, and half a minute later it has
  // gone through. The engine does the closing in (look().haze: the haze drawn in to a few hundred
  // metres and turned the colour of the dust); the splats here are the veil over the sky, the
  // rolling clouds and the streaming sand. In the eye's frame.
  function makeSandstorm(rng, ctx, strength) {
    const salt = ctx.biome.name === 'saltflat';
    const col = salt ? [0.6, 0.59, 0.56] : [0.52, 0.36, 0.2], pale = salt ? [0.8, 0.8, 0.77] : [0.8, 0.66, 0.44];   // the air, and the sand lit in it
    const DUR = 24 + 8 * rng(), VEIL = 22, CLOUD = 14, STREAK = 260;
    const veil = [], clouds = [], streaks = [];
    for (let i = 0; i < VEIL; i++) veil.push({ x: ((i >> 1) / (VEIL / 2 - 1) - 0.5) * 2 * ctx.tanHalfH * 3200 * 1.4, y: i % 2 ? 250 + 500 * rng() : 1300 + 900 * rng(), ph: rng() * 6.283 });
    for (let i = 0; i < CLOUD; i++) { const d = 120 + 520 * rng(); clouds.push({ d, u: rng(), y: 0.06 * d + 0.12 * d * rng(), v: 5 + 6 * rng(), ph: rng() * 6.283 }); }
    for (let i = 0; i < STREAK; i++) { const d = 3 + 70 * rng() * rng(); streaks.push({ d, u: rng(), y: 0.2 + (2.5 + 0.1 * d) * rng() * rng(), v: 14 + 16 * rng(), len: (0.7 + 1.6 * rng()) * (1 + d / 25), th: (0.03 + 0.04 * rng()) * (1 + d / 12), gate: rng(), ph: rng() * 6.283 }); }
    const B = block(VEIL + CLOUD + STREAK);
    let env = 0, kick = 0, gust = 0, lastT = 0;
    const wrap = (u, v, t, W) => W * (1 - 2 * (((u + (v * t) / (2 * W)) % 1 + 1) % 1));
    // Each kick is a gust: the sand streams faster and longer for a moment, more of it at once, and
    // the haze thickens a touch (the gusts add up to a distance carried; held for a still there is none).
    return blockShow(B, (t, moved, pinned) => {
      env = smooth01(t / 5) * smooth01((DUR - t) / 6); kick = S.beatBig;
      if (pinned) gust = 0; else gust += Math.max(0, t - lastT) * kick * 16;
      lastT = t;
      const thr = Math.min(1, env * (0.85 + 0.5 * kick));
      let i = 0;
      for (const o of veil) set(B.packed, i++, o.x + 300 * Math.sin(0.1 * t + o.ph), o.y, -3200, 1000, 800, 300, col[0], col[1], col[2], 0.93 * env, 0, 5);
      for (const o of clouds) {
        const W = ctx.tanHalfH * o.d * 1.5 + 0.5 * o.d;
        set(B.packed, i++, wrap(o.u, o.v, t, W), o.y + 0.03 * o.d * Math.sin(0.4 * t + o.ph), -o.d, 0.42 * o.d, 0.16 * o.d, 0.2 * o.d, pale[0] * 0.85, pale[1] * 0.85, pale[2] * 0.85, (0.38 + 0.1 * kick) * env, 0, 5);
      }
      for (const o of streaks) {
        if (o.gate > thr) { hide(B.packed, i++); continue; }
        const W = ctx.tanHalfH * o.d * 1.2 + 2;
        set(B.packed, i++, W * (1 - 2 * fract(o.u + (o.v * t + gust) / (2 * W))),o.y + 0.25 * Math.sin(2.1 * t + o.ph), -o.d, o.len * (1 + 0.8 * kick), o.th, 0.05, pale[0], pale[1], pale[2], Math.min(1, 0.45 + 0.3 * o.gate + 0.2 * kick), 0.06 * Math.sin(1.3 * t + o.ph));
      }
      touched(B.mesh, B.packed);
      return t < DUR;
    }, { look: () => ({ haze: Math.min(1, env * (0.91 + 0.08 * kick)), color: col }) });
  }

  // ---- choosing and running ---------------------------------------------------------------------
  const MAKERS = {
    train: makeTrain, flock: makeFlock, fireworks: makeFireworks, meteors: makeMeteors, balloons: makeBalloons, lanterns: makeLanterns,
    kites: makeKites, flurry: makeFlurry, fireflies: makeFireflies, herd: makeHerd, skein: makeSkein, lightning: makeLightning,
    aurora: makeAurora, drones: makeDrones, aircraft: makeAircraft, sandstorm: makeSandstorm,
  };
  // What each scenery has, in three lists:
  //   drop     its HIGHLIGHTS, set off at a high point of the music: the shows that answer the music
  //            hardest (things launch, burst, turn and flash on the beat)
  //   calm     what a breakdown brings: the gentler set pieces
  //   ambient  the small things that keep the scene alive between times, on their own clock (see
  //            AMBIENT_GAP): far off, to one side or brief, and only lightly musical
  // An entry is [show, weight, hours, style, opt]: hours are letters, d day, k dusk and dawn, n night
  // (all three if left out); style picks the show's variant, opt its options (n: a count). Shows
  // that need a starry sky wait for one. An ambient show is shared between sceneries where it belongs
  // in each, but no scenery's list is the same as another's.
  const NEEDS_STARS = new Set(['meteors', 'aurora', 'satellite']);
  const EVENTS = {
    _default: {
      drop: [['train', 3], ['fireworks', 3, 'n'], ['flock', 1, 'dk']],
      calm: [['flock', 2, 'dk'], ['balloons', 2, 'dk'], ['meteors', 3, 'n'], ['fireflies', 1, 'n']],
      ambient: [['skein', 1, 'dk', '', { n: 7 }], ['contrail', 1, 'dk'], ['aircraft', 1, 'n'], ['satellite', 1, 'n']],
    },
    downs: {
      // (nothing on the ground: the fields are hedged, and a rider or a herd goes straight through the hedges)
      drop: [['jets', 3, 'dk'], ['murmuration', 2, 'k'], ['train', 2], ['fireworks', 4, 'n']],
      calm: [['balloons', 3, 'dk'], ['murmuration', 2, 'dk'], ['skein', 1, 'dk'], ['meteors', 3, 'n'], ['fireflies', 2, 'kn']],
      ambient: [['raptors', 3, 'dk', 'kites', { d: 70, k: 1.9 }], ['flurry', 2, 'd', 'thistledown'], ['balloons', 1, 'dk', '', { n: 1 }],
        ['flock', 2, 'dk', '', { n: 9 }], ['flurry', 1, 'd', 'butterflies', { n: 30 }], ['contrail', 1, 'dk'], ['satellite', 2, 'n'], ['aircraft', 1, 'n'], ['fireflies', 1, 'n', '', { n: 70 }]],
    },
    pinewood: {
      drop: [['aurora', 5, 'n'], ['herd', 3, 'dk', 'deer'], ['lightning', 2], ['train', 3], ['flock', 1, 'dk']],
      calm: [['aurora', 4, 'n'], ['meteors', 2, 'n'], ['fireflies', 3, 'kn'], ['skein', 3, 'dk'], ['balloons', 1, 'd']],
      ambient: [['herd', 2, 'dk', 'deer', { n: 3 }], ['skein', 2, 'dk', '', { n: 7 }], ['raptors', 2, 'dk', 'eagles', { n: 1 }], ['flock', 1, 'dk', '', { n: 7 }],
        ['fireflies', 2, 'kn', '', { n: 80 }], ['satellite', 2, 'n', 'flare'], ['aircraft', 1, 'n'], ['contrail', 1, 'd']],
    },
    saltflat: {
      drop: [['sandstorm', 3], ['herd', 3, 'dk', 'vicunas'], ['flock', 3, 'dk'], ['train', 2], ['fireworks', 2, 'n']],
      calm: [['flock', 3, 'dk'], ['balloons', 1, 'd'], ['meteors', 4, 'n']],
      ambient: [['caravan', 3, 'dk', 'llamas'], ['dustdevil', 3, 'dk', 'salt'], ['raptors', 2, 'dk', 'condors'], ['rider', 1, 'dkn', 'cyclists'],
        ['satellite', 2, 'n', 'train'], ['satellite', 2, 'n'], ['contrail', 1, 'd']],
    },
    dunes: {
      drop: [['sandstorm', 4, 'dk'], ['herd', 2, 'dk', 'gazelles'], ['train', 2], ['lasers', 3, 'n', 'festival'], ['lanterns', 2, 'n']],
      calm: [['balloons', 2, 'dk'], ['meteors', 4, 'n'], ['lanterns', 2, 'n']],
      ambient: [['caravan', 3, 'dk', 'camels'], ['dustdevil', 3, 'dk', 'sand'], ['raptors', 2, 'dk', 'vultures'], ['rider', 2, 'dkn', 'camel'],
        ['balloons', 1, 'd', '', { n: 1 }], ['satellite', 2, 'n', 'flare'], ['lanterns', 1, 'n', '', { n: 12 }]],
    },
    nightcity: {
      drop: [['lasers', 4], ['drones', 3], ['fireworks', 3], ['train', 2]],
      calm: [['drones', 2], ['lanterns', 3], ['fireworks', 1]],
      ambient: [['helicopter', 3, 'dkn', 'searchlight'], ['blimp', 3, 'dkn', 'sign'], ['aircraft', 2], ['helicopter', 1], ['lanterns', 1, 'kn', '', { n: 12 }]],
    },
    motorway: {
      drop: [['fireworks', 4], ['lasers', 3, 'kn', 'festival'], ['drones', 2], ['train', 2]],
      calm: [['meteors', 4], ['lanterns', 2], ['drones', 1]],
      ambient: [['helicopter', 2], ['aircraft', 2], ['blimp', 1, 'dkn', 'glow'], ['satellite', 2, 'n', 'train'], ['satellite', 1, 'n', 'flare']],
    },
    karst: {
      // (no petals here: there are no cherries in this country)
      drop: [['fireworks', 4, 'kn'], ['fireflies', 3, 'n', 'sync'], ['lanterns', 2, 'kn'], ['flock', 3, 'dk'], ['kites', 2, 'd'], ['train', 2]],
      calm: [['lanterns', 4, 'kn'], ['kites', 2, 'd'], ['skein', 2, 'dk', 'cranes'], ['fireflies', 2, 'n'], ['meteors', 1, 'n']],
      ambient: [['kites', 2, 'd', '', { n: 3 }], ['flurry', 2, 'd', 'dragonflies'], ['raptors', 2, 'dk', 'cranes'], ['skein', 1, 'dk', 'cranes', { n: 5 }],
        ['lanterns', 2, 'kn', '', { n: 12 }], ['fireflies', 2, 'n', '', { n: 70 }], ['satellite', 1, 'n']],
    },
    himalaya: {
      drop: [['avalanche', 4, 'dk'], ['flurry', 3, 'dkn', 'snow'], ['balloons', 2, 'd', 'paraglider'], ['lightning', 1], ['lanterns', 2, 'n'], ['train', 1]],
      calm: [['kites', 2, 'd'], ['lanterns', 2, 'kn'], ['flock', 1, 'dk'], ['meteors', 4, 'n']],
      ambient: [['caravan', 3, 'dk', 'yaks'], ['raptors', 2, 'dk', 'eagles'], ['flurry', 1, 'dk', 'spindrift'], ['kites', 1, 'd', '', { n: 2 }],
        ['dustdevil', 1, 'dk', 'snow'], ['balloons', 1, 'd', 'paraglider', { n: 1 }], ['satellite', 2, 'n'], ['satellite', 1, 'n', 'flare'], ['lanterns', 1, 'kn', '', { n: 12 }]],
    },
    winter: {
      drop: [['aurora', 5, 'n'], ['flurry', 3, 'dkn', 'snow'], ['herd', 3, 'dk', 'reindeer'], ['train', 2], ['fireworks', 2, 'n']],
      calm: [['aurora', 4, 'n'], ['lanterns', 2, 'kn'], ['meteors', 2, 'n'], ['skein', 2, 'dk', 'swans']],
      ambient: [['rider', 3, 'dkn', 'dogsled', { d: 27 }], ['flurry', 1, 'dk', 'spindrift'], ['skein', 2, 'dk', 'swans', { n: 5 }], ['dustdevil', 1, 'd', 'snow'],
        ['herd', 2, 'dk', 'reindeer', { n: 3 }], ['satellite', 2, 'n', 'train'], ['satellite', 1, 'n']],
    },
    fuji: {
      drop: [['fireworks', 4, 'kn'], ['flurry', 3, 'dk', 'petals'], ['murmuration', 2, 'k'], ['train', 3], ['kites', 1, 'd']],
      calm: [['flurry', 3, 'dk', 'petals'], ['lanterns', 3, 'kn'], ['skein', 2, 'dk', 'cranes'], ['kites', 1, 'd'], ['fireflies', 2, 'n'], ['meteors', 1, 'n']],
      ambient: [['kites', 2, 'd', '', { n: 3 }], ['raptors', 2, 'dk', 'cranes', { n: 2 }], ['flurry', 1, 'd', 'dragonflies'], ['skein', 1, 'dk', 'cranes', { n: 5 }],
        ['lanterns', 2, 'kn', '', { n: 12 }], ['fireflies', 1, 'n', '', { n: 60 }], ['satellite', 1, 'n']],
    },
    tropics: {
      drop: [['lightning', 3], ['flock', 3, 'dk'], ['breach', 3, 'dk'], ['fireflies', 3, 'n', 'sync'], ['fireworks', 2, 'n'], ['train', 2]],
      calm: [['flurry', 3, 'd', 'butterflies'], ['breach', 2, 'dk', 'dolphins'], ['lanterns', 2, 'kn'], ['fireflies', 2, 'kn'], ['meteors', 2, 'n']],
      ambient: [['rider', 2, 'dkn', 'tuktuk'], ['skein', 2, 'dk', 'pelicans', { n: 7 }], ['rainbow', 2, 'd'], ['blimp', 1, 'dk'],
        ['flurry', 1, 'dk', 'butterflies', { n: 25 }], ['flurry', 1, 'd', 'dragonflies'], ['fireflies', 2, 'n', '', { n: 80 }], ['lanterns', 1, 'n', '', { n: 12 }]],
    },
    alps: {
      drop: [['jets', 3, 'dk', 'tricolore'], ['balloons', 3, 'd', 'paraglider'], ['avalanche', 1, 'dk'], ['lightning', 2], ['train', 3], ['fireworks', 3, 'n']],
      calm: [['balloons', 3, 'dk'], ['flurry', 2, 'd', 'butterflies'], ['meteors', 3, 'n']],
      ambient: [['raptors', 3, 'dk', 'eagles'], ['balloons', 1, 'd', 'paraglider', { n: 1 }], ['contrail', 2, 'dk'], ['flurry', 1, 'd', 'thistledown'],
        ['aircraft', 1, 'kn'], ['satellite', 2, 'n'], ['satellite', 1, 'n', 'flare']],
    },
    monsoon: {
      drop: [['lightning', 5], ['fireflies', 3, 'n', 'sync'], ['flock', 2, 'dk'], ['train', 2]],
      calm: [['lanterns', 3, 'kn'], ['fireflies', 3, 'kn'], ['flock', 2, 'dk'], ['kites', 1, 'd']],
      ambient: [['rainbow', 3, 'd'], ['aircraft', 1, 'n'], ['flock', 1, 'dk', '', { n: 6 }], ['flurry', 2, 'd', 'dragonflies'],
        ['kites', 1, 'd', '', { n: 2 }], ['raptors', 2, 'dk', 'storks'], ['lanterns', 2, 'kn', '', { n: 12 }], ['fireflies', 2, 'n', '', { n: 80 }]],
    },
    tuscany: {
      drop: [['fireworks', 4, 'kn'], ['jets', 3, 'd', 'tricolore'], ['murmuration', 2, 'k'], ['herd', 1, 'dk', 'horses'], ['train', 3]],
      calm: [['balloons', 4, 'dk'], ['murmuration', 2, 'dk'], ['fireflies', 3, 'kn'], ['meteors', 2, 'n']],
      ambient: [['aircraft', 1, 'n'], ['raptors', 1, 'dk', 'kites', { n: 1 }], ['flurry', 1, 'd', 'thistledown'], ['balloons', 1, 'dk', '', { n: 2 }],
        ['rider', 1, 'dk', 'horse'], ['contrail', 1, 'dk'], ['fireflies', 2, 'n', '', { n: 60 }], ['satellite', 1, 'n']],
    },
    autumn: {
      drop: [['flurry', 4, 'dk', 'leaves'], ['murmuration', 3, 'dk'], ['aurora', 4, 'n'], ['train', 2]],
      calm: [['skein', 3, 'dk'], ['flurry', 2, 'dk', 'leaves'], ['balloons', 1, 'd'], ['aurora', 3, 'n'], ['meteors', 2, 'n']],
      ambient: [['skein', 2, 'dk', 'swans', { n: 5 }], ['flock', 1, 'dk', '', { n: 8 }], ['raptors', 1, 'dk', 'eagles', { n: 1 }], ['contrail', 1, 'dk'], ['aircraft', 1, 'n'],   // (nothing on the ground: it is mostly lake)
        ['flurry', 1, 'd', 'thistledown'], ['satellite', 2, 'n', 'flare'], ['fireflies', 1, 'n', '', { n: 60 }]],
    },
    atlantic: {
      drop: [['breach', 4, 'dk'], ['lightning', 2], ['murmuration', 2, 'k'], ['jets', 1, 'd'], ['aurora', 3, 'n'], ['fireworks', 2, 'n']],
      calm: [['breach', 3, 'dk', 'dolphins'], ['skein', 2, 'dk'], ['aurora', 2, 'n'], ['meteors', 2, 'n']],   // (nothing that stands on the ground: out there is the sea)
      ambient: [['rainbow', 2, 'd'], ['flurry', 2, 'dk', 'spray'], ['raptors', 2, 'dk', 'seaeagles'], ['jets', 1, 'd', 'pair'],
        ['skein', 1, 'dk', '', { n: 7 }], ['satellite', 2, 'n'], ['satellite', 1, 'n', 'flare'], ['aircraft', 1, 'n']],
    },
    estuary: {
      drop: [['jets', 3, 'dk'], ['murmuration', 2, 'k'], ['lightning', 1], ['train', 3], ['drones', 3, 'n'], ['fireworks', 2, 'n']],
      calm: [['skein', 3], ['murmuration', 2, 'dk'], ['drones', 1, 'n'], ['meteors', 1, 'n']],
      ambient: [['helicopter', 2], ['blimp', 1], ['skein', 2, 'dk', '', { n: 9 }], ['jets', 1, 'd', 'pair'], ['raptors', 1, 'dk', 'storks'],
        ['aircraft', 2, 'kn'], ['contrail', 1, 'd']],
    },
    bayou: {
      drop: [['fireflies', 4, 'kn', 'sync'], ['lightning', 3], ['flock', 3, 'dk'], ['murmuration', 2, 'k'], ['fireworks', 1, 'n'], ['train', 1]],
      calm: [['fireflies', 4, 'kn'], ['flock', 2, 'dk'], ['lanterns', 2, 'kn'], ['meteors', 1, 'n']],
      ambient: [['flurry', 3, 'd', 'dragonflies'], ['skein', 2, 'dk', 'pelicans', { n: 7 }], ['raptors', 2, 'dk', 'vultures'], ['flock', 1, 'dk', '', { n: 8 }],
        ['fireflies', 3, 'kn', '', { n: 90 }], ['satellite', 1, 'n'], ['lanterns', 1, 'n', '', { n: 12 }]],
    },
    // the drafts (biomes/drafts.js)
    savannah: {
      // (it has its own herds, elephants, people and truck, a river and a pan: nothing that walks)
      drop: [['lightning', 3], ['murmuration', 4, 'dk'], ['balloons', 2, 'd'], ['train', 2], ['fireflies', 3, 'n', 'sync'], ['meteors', 2, 'n']],
      calm: [['balloons', 3, 'dk'], ['skein', 2, 'dk', 'pelicans'], ['fireflies', 3, 'n'], ['meteors', 2, 'n']],
      ambient: [['raptors', 3, 'dk', 'vultures'], ['contrail', 1, 'dk'], ['raptors', 1, 'dk', 'storks'], ['dustdevil', 2, 'd', 'sand'], ['flock', 1, 'dk', '', { n: 8 }],
        ['balloons', 1, 'dk', '', { n: 1 }], ['satellite', 2, 'n'], ['satellite', 1, 'n', 'flare'], ['fireflies', 2, 'n', '', { n: 60 }]],
    },
    port: {
      drop: [['lasers', 4, 'n'], ['fireworks', 3, 'kn'], ['drones', 3, 'n'], ['jets', 3, 'd'], ['flock', 2, 'dk'], ['train', 3]],
      calm: [['drones', 2, 'n'], ['lanterns', 2, 'kn'], ['skein', 2, 'dk', 'pelicans'], ['flock', 1, 'dk']],
      ambient: [['blimp', 2], ['helicopter', 2], ['skein', 1, 'dk', 'pelicans', { n: 5 }], ['flurry', 1, 'dk', 'spray'], ['aircraft', 2, 'kn'], ['jets', 1, 'd', 'pair']],
    },
    fjord: {   // (held in the polar night: everything here has to show in the dark)
      drop: [['aurora', 5, 'n'], ['breach', 2], ['flurry', 2, 'dkn', 'snow'], ['avalanche', 2, 'dk'], ['fireworks', 2, 'n'], ['jets', 1, 'd'], ['train', 1]],
      calm: [['aurora', 4, 'n'], ['meteors', 3, 'n'], ['lanterns', 2, 'kn'], ['skein', 2, 'dk', 'swans']],
      ambient: [['rider', 2, 'dkn', 'dogsled', { d: 27 }], ['satellite', 2, 'n'], ['satellite', 1, 'n', 'flare'], ['satellite', 1, 'n', 'train'], ['flurry', 1, 'dkn', 'spindrift'],
        ['lanterns', 1, 'kn', '', { n: 12 }], ['raptors', 3, 'dk', 'seaeagles'], ['skein', 1, 'dk', 'swans', { n: 7 }], ['rainbow', 1, 'd']],
    },
  };
  // The shows kept in their own files (./shows): each is a module { name, make(T, rng, ctx,
  // strength, opt) } handed the toolkit T.
  const T = { THREE, S, sky, params, push, set, hide, block, blockShow, meshOf, drop, touched, smooth01, pick, fract, CAMERA_HEIGHT, SOLID, SHARP, hashInts, makeRng };
  const register = (mod) => { MAKERS[mod.name] = (rng, ctx, strength, opt) => mod.make(T, rng, ctx, strength, opt); };
  SHOW_MODULES.forEach(register);

  const optOf = (e) => ({ ...(e[4] || {}), ...(e[3] ? { style: e[3] } : {}) });
  const keyOf = (kind, opt) => kind + ':' + ((opt && opt.style) || '') + (opt && opt.n ? '#' : '');
  // -> [show, opt] or null, from the scenery's list for a drop, a breakdown or 'ambient'. Never one
  // of the last two shows of its tier, while the scenery has others.
  function choose(kind, ctx) {
    const tbl = EVENTS[ctx.biome.name] || EVENTS._default;
    const phase = ctx.night ? 'n' : ctx.dusk ? 'k' : 'd';
    const tier = kind === 'ambient' ? 'amb' : 'high', last = lastKeys[tier];
    const all = (kind === 'drop' ? tbl.drop : kind === 'breakdown' ? tbl.calm : kind === 'ambient' ? tbl.ambient || EVENTS._default.ambient : [])
      // (a scenery may say a show does not suit the country outside just now: biome.suits)
      .filter(([k, , when = 'dkn', style]) => MAKERS[k] && (when || 'dkn').includes(phase) && (!NEEDS_STARS.has(k) || ctx.starsOut)
        && (!ctx.biome.suits || ctx.biome.suits(k, style, S.travelled + 60, ctx.rawTerrain || ctx.terrain)));
    if (!all.length) return null;
    const key = (e) => keyOf(e[0], optOf(e));
    let list = all.filter((e) => !last.slice(-2).includes(key(e)));
    if (!list.length) list = all.filter((e) => key(e) !== last[last.length - 1]);
    if (!list.length) list = all;
    let r = Math.random() * list.reduce((s, e) => s + e[1], 0);
    for (const e of list) { r -= e[1]; if (r < 0) return [e[0], optOf(e)]; }
    return [list[0][0], optOf(list[0])];
  }
  function start(tier, kind, ctx, { direct = false, strength = 1, seed, opt = {} } = {}) {
    end(tier);
    const rng = makeRng(seed);
    const obj = MAKERS[kind](rng, ctx, strength, opt);
    slots[tier] = { kind, opt, t: 0, direct, moved: 0, from: S.travelled, obj };
    lastKeys[tier].push(keyOf(kind, opt)); if (lastKeys[tier].length > 4) lastKeys[tier].shift();
  }
  function end(tier) {
    const sh = slots[tier];
    if (!sh) return;
    sh.obj.dispose(); slots[tier] = null;
    if (tier === 'amb') ambDue = S.time + AMBIENT_GAP[0] + (AMBIENT_GAP[1] - AMBIENT_GAP[0]) * Math.random();
  }
  const endAll = () => { end('high'); end('amb'); ambDue = -1; };
  // An ambient show, now: one of the scenery's, at half strength.
  function startAmbient(ctx, direct = false) {
    const pickd = choose('ambient', ctx);
    ambCount++;
    if (pickd) start('amb', pickd[0], ctx, { direct, strength: 0.5, seed: hashInts(S.seed, 7003, ambCount), opt: pickd[1] });
    else ambDue = S.time + AMBIENT_GAP[1];
  }

  // Once a frame. ctx: { dt, running, stopped, biome, terrain, tanHalfH, tanHalfV, shift }
  function update(ctx) {
    const on = (params.events ?? 1) > 0 && !reducedMotion;
    const lum = 0.3 * sky.lightTint.r + 0.59 * sky.lightTint.g + 0.11 * sky.lightTint.b;
    ctx.starsOut = sky.stars() > 0.05;
    ctx.night = ctx.starsOut || lum < 0.42;
    ctx.dusk = ctx.night || lum < 0.62;
    const tunnel = S.tunnel, free = on && ctx.running && !ctx.stopped && !tunnel;
    // The speed a show plans by when it is made: the train's cruising speed, not its speed at that
    // instant (it may be pulling away, or slowed for a moment).
    ctx.pace = Math.max(S.speed, S.cruise || 0);
    // The ground the shows stand things on: where a scenery draws its own land (a biome's ground():
    // the mountain sceneries, whose terrain is flat) the shows are handed that as terrain.height.
    if (ctx.biome.ground && ctx.terrain) {
      const t = ctx.terrain, b = ctx.biome;
      if (landFor.t !== t || landFor.b !== b) { const w = Object.create(t); w.height = (wx, d) => b.ground(wx, d, t); landFor = { t, b, w }; }
      ctx.rawTerrain = t; ctx.terrain = landFor.w;
    }
    // fire= in the URL (read each frame, so a script can change it): a kind of event goes through
    // the director; 'ambient' starts one of the scenery's ambient shows; a show starts directly,
    // once the view is running and out of any tunnel
    if ((params.fire || '') !== lastFire) { lastFire = params.fire || ''; pending = lastFire; }
    if (pending && ctx.running) {
      if (!on) pending = '';
      else if (pending === 'drop' || pending === 'breakdown') { director.fireEvent(pending); pending = ''; }
      else if (pending === 'ambient') { if (free) { startAmbient(ctx); pending = ''; } }
      // (a show by name, its style after a colon and any options after another: fire=flurry:leaves,
      // fire=herd:reindeer, fire=flock::n=9)
      else if (!MAKERS[pending.split(':')[0]]) pending = '';
      else if (free) {
        fired++;
        const [k, style, rest] = pending.split(':'), opt = style ? { style } : {};
        for (const kv of (rest || '').split(',')) { const [a, b] = kv.split('='); if (a) opt[a] = isNaN(+b) ? b : +b; }
        start('high', k, ctx, { direct: true, seed: hashInts(S.seed, 7001, fired), opt });
        pending = '';
      }
    }
    // the music's events (the director has already kept them out of tunnels, stops and quiet spells):
    // a drop sets off a highlight, a breakdown one of the calm ones (or, where the scenery has none
    // for this hour, an ambient show at once)
    const ev = S.event;
    if (ev && ev.seq !== lastSeq) {
      lastSeq = ev.seq;
      if (free && S.time - ev.at < 2) {
        const pickd = choose(ev.kind, ctx);
        if (pickd) start('high', pickd[0], ctx, { strength: ev.strength || 1, seed: hashInts(S.seed, 7002, ev.seq), opt: pickd[1] });
        else if (ev.kind === 'breakdown' && !slots.amb) startAmbient(ctx);
      }
    }
    // the ambient shows keep their own time: one a while after the last has gone, begun on a beat
    // where there is one to hear (never while the train stands or in a tunnel)
    if (free && !slots.amb) {
      if (ambDue < 0) ambDue = S.time + AMBIENT_FIRST[0] + (AMBIENT_FIRST[1] - AMBIENT_FIRST[0]) * Math.random();
      else if (S.time >= ambDue && (S.beat > 0.7 || S.time >= ambDue + 2.5)) startAmbient(ctx);
    }
    for (const tier of TIERS) {
      const sh = slots[tier];
      if (!sh) continue;
      if (!on || (tunnel && tunnel.phase === 'inside')) { end(tier); continue; }
      // a held moment for a still; otherwise the show's own clock, which runs on when the train
      // stops (a show finishes rather than freezing), and the land it is set in slides past
      const pin = sh.direct && params.eventT >= 0;
      if (pin) { sh.t = params.eventT; sh.moved = S.speed * sh.t; }
      else { sh.t += ctx.dt; sh.moved = S.travelled - sh.from; }
      if (!sh.obj.update(sh.t, sh.moved, pin) && !pin) end(tier);
    }
  }

  const statOf = (sh) => (sh ? { kind: sh.kind, style: sh.opt.style || '', t: +sh.t.toFixed(2), splats: sh.obj.splats() } : null);
  return {
    update,
    table: () => EVENTS,                   // (scripts/check-shows.mjs)
    register,                           // (a show module not in SHOW_MODULES: the preview script's show=)
    busy: () => !!(slots.high || slots.amb),   // the engine stays out of its idle mode while a show runs
    // What the show now running does to the light and the air, if anything: { flash: 0..1 } lights
    // the land for an instant, { haze: 0..1, color } draws the haze in and colours it. null otherwise.
    look: () => { for (const tier of TIERS) { const sh = slots[tier]; if (sh && sh.obj.look) return sh.obj.look(); } return null; },
    clear: endAll,                         // a change of scenery ends any show
    stats: () => { const s = statOf(slots.high); const a = statOf(slots.amb); return s || a ? { ...(s || {}), ambient: a } : null; },
    dispose: endAll,
  };
}
