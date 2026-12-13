// "Bayou": Louisiana swamp country at dusk, seen from a train on a low timber trestle over black
// water. The subject, in this order: Spanish moss, the trees it hangs from, and their reflections.
//
// THE HEIGHT. The rail stands 2 m over the water (LV), the eye 4.6 m: the water is seen at a graze,
// black near the trestle (the eye looks down into tannin water) and a mirror from about 40 m out.
// The trestle itself is under the window and is not drawn; there is no overhead line (a swamp
// trestle has none). The shared terrain is flat at the water level (for the engine's events); the
// biome's own heights (heightAt) put land beyond each section's shore.
//
// THE LAYOUT (world x, cached per world seed, so chunks and bands agree). Sections of SECLEN m, the
// shore blending between kinds on a long diagonal: SWAMP (open water, cypress and tupelo in islands,
// lines and lone trees 45 to 480 m out with open water between, the swamp forest's ragged flat-
// topped edge 380 to 760 m out), BAYOU (a channel; the far bank 95 to 150 m out with its front
// rank of mossy trees seen whole; shacks on stilts with tin roofs, porches, rocking chairs and porch
// lights, houseboats, jetties, pirogues and skiffs, crawfish floats, a bait shop with a neon sign),
// HIGH (the line on a bank through higher ground: live oaks everywhere, and places: an oak alley to
// a raised plantation house, the edge of town with gas lamps, shotgun houses, Creole cottages and an
// iron-lace gallery, an above-ground cemetery under oaks, the levee with cattle and a ship's upper
// works over it), RIVER (the far shore 1.3 to 2 km off, towboats pushing barges, and, one section
// in two or so, the paddle steamer 250 to 560 m out: three white decks, twin stacks, a red stern
// wheel turning, deck lights at dusk). Across the wet country: MOSS SET PIECES (a great live oak on a
// hummock, a great cypress, or a dead snag, alone on open water 45 to 120 m out and draped far more
// heavily than anything round it, about one a kilometre), dead trees leaning out of the water with
// moss on them, and BOARDWALKS (a plank walk on posts winding through the cypress water 36 to 112 m
// out for a few hundred metres, every one to three kilometres: landings, an angler, a heron on the
// rail, lanterns that chase by night, a fishing shack at the end of a spur).
//
// THE MOSS (festoon). Each festoon is a beard hanging from a point on a limb or under a tuft: a clot
// at the limb, a soft translucent body over its upper part, and three to seven strands of different
// lengths, the middle ones longest so it tapers to a wisp, each a line of needle splats laid end to
// end; pale on the sun's side and in front, dark grey-green behind and on the shaded side, so a
// curtain has depth. Beards run 1 to 6 m (half as long again on the set pieces), hang every metre or
// so along the cypress limbs, and on the live oaks from limbs held clear of the lawn and from the
// crown's underside, in front of a dark interior. Far off (cheapTree) a mossy tree keeps a veil of
// grey-green strokes under its dark crown.
// It sways: MOVE.SWAY, with each piece carrying MSW of its depth below the limb (not its height
// above a root) in its thin axis, so the attachment stays put and the tip swings furthest, a few
// tens of centimetres (see MSW and festoon()). The clots answer the hats and snares in turns, one of
// eight chorus groups per tree (mossPen), so curtain heads light and lift a little tree by tree.
// Trees, trunks and leaves take their tree's one grove group (cypress 0 or 2, tupelo, live oak and
// palmetto 1 or 3, by a world hash of the tree, so neighbours alternate).
//
// THE REFLECTIONS. Everything standing in or by the water goes through a mirroring pen (put): its
// image in the water plane, darker and browner, MOVE.STILL (moss's image sways with it; a light's
// image is a light, a chasing lamp's image chases). The water is a veil over that mirror world
// whose opacity follows Fresnel's law for the angle the eye looks down at it (fillSurface), broken by
// dark ripples, over the underlay: the sky as the dark water mirrors it.
//
// THE MUSIC. Trees and the town's houses in grove groups; lily pads, flowers, hyacinth, lotus and
// duckweed in chorus groups by colour and place; reeds, grass and moss sway (the moss's clots in
// chorus groups by tree); people and animals FLASH; boats, buildings, boardwalks, tombs and
// reflections STILL; mist and smoke VAPOUR; washing and flags FLAG. Fireflies at dusk and night
// (fireflyHour) are small yellow-green lights over the margins (they answer the hats and snares by
// themselves) and, along some banks, strings of them on MOVE.CHASE; the gas lamps, the boardwalks'
// lanterns and the steamer's deck lights chase too.
//
// THE DREAMLIKE LEVEL (ctx.dials, all 0 at level 0): scale gives moss of impossible length,
// trailing into the water like curtains, and alligators the size of dragons; topology lifts some
// islands clear of the water on balls of earth and hanging roots; logic sails the steamer in the sky.
import { hashInts, hashString, makeRng, noise1, noise2 } from '../rng.js';
import { makeTerrain } from '../terrain.js';
import {
  KIND, MOVE, makeOut, worldSeed, worldRng, cellsAround, mul3, mix3, smooth, clamp, lerp, quatYaw,
  quatXTo, quatMul, quatAxis, rotY, grove, chorus, flightCell, flyBody, flyWing, FLIGHT, Q_ID, blade,
} from './kit.js';

// ---------------------------------------------------------------------------------------------
// Palette, constants
// ---------------------------------------------------------------------------------------------
const PAL = {
  ground: [0.06, 0.055, 0.04],
  // what the engine draws below the horizon behind the splats: the sky as the tannin water mirrors
  // it, darker than the sky (it runs from the haze colour at the horizon to this below it, and
  // takes the time of day's tint, so at night it is near black). The water's veil (fillSurface)
  // darkens it toward the trestle and breaks it with dark ripples.
  underlay: [0.3, 0.33, 0.36],
  foliage: [0.2, 0.28, 0.12],
  rock: [0.3, 0.28, 0.25],
  ballast: [0.36, 0.33, 0.29],
};
const CAMY = 2.6;
const LV = -2.0;                 // the water: the rail stands 2 m over it on the trestle
const EYE = CAMY - LV;           // the eye's height above the water
const STILL = MOVE.STILL, FLASH = MOVE.FLASH, SWAY = MOVE.SWAY, CHASE = MOVE.CHASE, VAPOUR = MOVE.VAPOUR, FLAG = MOVE.FLAG;
const PXM = 1158;                // pixels a metre at one metre, 1080p

function hourOf(ctx) { const h = ctx.hour != null ? ctx.hour : 12; return ((h % 24) + 24) % 24; }
function lightsOn(ctx) { const h = hourOf(ctx); return h > 18.8 || h < 6.9; }
// How many of the fireflies are out: none while the sky is light (the sun sets at 20:00), all by
// 20:36, fading out again before dawn (about 05:36).
function fireflyHour(ctx) { const h = hourOf(ctx); return h > 12 ? smooth(20.1, 20.6, h) : 1 - smooth(5.1, 5.6, h); }

// Yaw quaternions in a table: leaf splats take one at random (no allocation per splat).
const YAWQ = [];
for (let i = 0; i < 16; i++) YAWQ.push(quatYaw((i / 16) * Math.PI));
// Leaf strokes: a yaw and a tilt of up to 35 degrees either way, so a tuft is a ragged spray and
// not a level disc.
const LEAFQ = [];
for (let i = 0; i < 32; i++) LEAFQ.push(quatMul(quatYaw((i / 32) * Math.PI * 2), quatAxis(0, 0, 1, (((i * 7) % 11) / 10 - 0.5) * 1.2)));

// ---------------------------------------------------------------------------------------------
// Reflections. A pen is where a thing's splats go: put() draws a splat with the pen's motion class
// and, if the pen mirrors, a second time as its image in the water plane: the same x and distance,
// y' = LV - (y - LV), its turn mirrored (a reflection in a horizontal plane takes a quaternion
// (x, y, z, w) to (-x, y, -z, w)), drawn out a little downward, darker and browner (tannin water),
// and MOVE.STILL, except moss, whose image sways with it (the encoding below works as well upside
// down: the lean is along x and in proportion to the depth below the limb). A light's image is a
// light, fainter, with the light's own class (a chasing lamp's image flares with it).
// ---------------------------------------------------------------------------------------------
function pen(out, move = 0, mir = false) { return { out, move, mir }; }
function put(p, x, y, z, sx, sy, sz, r, g, b, a, qx, qy, qz, qw, kind, mv) {
  const m = mv < 0 ? 0 : (mv || p.move);
  const kept = p.out(x, y, z, sx, sy, sz, r, g, b, a, qx, qy, qz, qw, kind, m);
  if (kept && p.mir) mirror(p.out, x, y, z, sx, sy, sz, r, g, b, a, qx, qy, qz, qw, kind, m);
  return kept;
}
function mirror(out, x, y, z, sx, sy, sz, r, g, b, a, qx, qy, qz, qw, kind, m) {
  const h = y - LV;
  if (h <= -0.05) return;
  const yy = LV - h * 1.03;
  if (kind === KIND.LIGHT && Math.max(r, g, b) >= 0.97) {
    out(x, yy, z, sx * 1.1, sy * 1.6, sz, r, g, b, a * 0.55, -qx, qy, -qz, qw, KIND.LIGHT, (m & 15) === CHASE ? CHASE : 0);
    return;
  }
  const mm = (m & 15) === SWAY ? SWAY : STILL;
  out(x, yy, z, sx * 1.03, sy * 1.12, sz, r * 0.6, g * 0.56, b * 0.48, a, -qx, qy, -qz, qw, kind === KIND.SURREAL ? KIND.SURREAL : KIND.OTHER, mm);
}

// ---------------------------------------------------------------------------------------------
// World layout: pure functions of world x (and distance), cached per world seed.
// The line runs through four kinds of country in sections of SECLEN metres, dealt four at a time
// in a hashed order (every kind once in 4 km, none twice running):
//   SWAMP  open black water, cypress and tupelo standing in it in islands, clumps and lines from 45
//          to 480 m, the swamp forest's ragged flat-topped edge 380 to 760 m out
//   BAYOU  a channel: the far bank 95 to 150 m out, its front rank of mossy cypress seen whole,
//          shacks on stilts, houseboats, jetties, boats
//   HIGH   the line on a bank through higher ground: live oaks hung with moss, an oak alley and its
//          plantation house, the edge of town (shotgun houses, Creole cottages, gas lamps), an
//          above-ground cemetery, the levee
//   RIVER  the big river or a wide lake reach: the far shore 1.3 to 2 km off, a paddle steamer now
//          and then, tugs and barges
// The far shore's distance (shore) blends between kinds over TRANS metres either side of a border,
// so a shore swings in or out on a long diagonal and never steps.
// ---------------------------------------------------------------------------------------------
// (Sections were 1500 m with the kind drawn by weight, swamp allowed to repeat: runs of 8 to 13 km of
// water with no land were common, a whole song or two. They are 1000 m now (36 s at 100 km/h) and
// dealt in hands of four, each hand all four kinds in a hashed order, so every 4 km of line passes
// swamp, bayou, higher ground and river, and no kind comes twice running.)
const SECLEN = 1000, TRANS = 200;
const SECT = { SWAMP: 0, BAYOU: 1, HIGH: 2, RIVER: 3 };
const worlds = new Map();
function world(ctx) {
  const ws = worldSeed(ctx);
  let W = worlds.get(ws);
  if (W) return W;
  W = { ws, misc: new Map(), xb: new Map() };
  W.H = (wx, d) => heightAt(W, wx, d);
  worlds.set(ws, W);
  if (worlds.size > 6) worlds.delete(worlds.keys().next().value);
  return W;
}
function cache(W, type, i, make) {
  const key = type * 4194304 + i;
  let v = W.misc.get(key);
  if (v === undefined) { v = make(); if (W.misc.size > 60000) W.misc.clear(); W.misc.set(key, v); }
  return v;
}
function handOf(W, b) {
  const p = [0, 1, 2, 3];
  for (let k = 3; k > 0; k--) { const j = hashInts(W.ws, 501, b, k) % (k + 1), t = p[k]; p[k] = p[j]; p[j] = t; }
  return p;
}
function sectOf(W, i) {
  return cache(W, 1, i, () => {
    const b = Math.floor(i / 4), p = handOf(W, b);
    // (a hand that would open on the kind the last one closed on swaps its first two; the swap
    // never moves a hand's last card, so this needs no look further back)
    if (p[0] === handOf(W, b - 1)[3]) { const t = p[0]; p[0] = p[1]; p[1] = t; }
    return p[i - b * 4];
  });
}
function shoreOf(W, t, wx) {
  switch (t) {
    case SECT.SWAMP: return 380 + 380 * noise1(wx / 700, W.ws + 11);
    case SECT.BAYOU: return 95 + 55 * noise1(wx / 260, W.ws + 12);
    case SECT.HIGH: return 9;
    default: return 1300 + 700 * noise1(wx / 1500, W.ws + 13);
  }
}
// Per world x, tabulated every XS metres in blocks: the shore and the share of each kind.
const XS = 4, XB = 256;
function xBlock(W, b) {
  let blk = W.xb.get(b);
  if (blk) return blk;
  blk = { shore: new Float32Array(XB + 1), w: [new Float32Array(XB + 1), new Float32Array(XB + 1), new Float32Array(XB + 1), new Float32Array(XB + 1)] };
  for (let k = 0; k <= XB; k++) {
    const wx = (b * XB + k) * XS;
    const i = Math.floor(wx / SECLEN), u = wx - i * SECLEN;
    let ta = sectOf(W, i), tb = ta, f = 0;
    if (u < TRANS) { tb = sectOf(W, i - 1); f = 1 - smooth(-TRANS, TRANS, u); }
    else if (u > SECLEN - TRANS) { tb = sectOf(W, i + 1); f = smooth(-TRANS, TRANS, u - SECLEN); }
    const sa = shoreOf(W, ta, wx), sb = tb === ta ? sa : shoreOf(W, tb, wx);
    // (blended in log distance, so a swing from 9 m to a kilometre runs evenly)
    blk.shore[k] = Math.exp(lerp(Math.log(sa), Math.log(sb), f));
    for (let t = 0; t < 4; t++) blk.w[t][k] = (t === ta ? 1 - f : 0) + (t === tb ? f : 0);
  }
  W.xb.set(b, blk);
  if (W.xb.size > 400) W.xb.delete(W.xb.keys().next().value);
  return blk;
}
const XI = { shore: 0, w: [0, 0, 0, 0], t: 0 };
// Info at world x: { shore, w[kind], t (the main kind) }. Pass your own object to keep one.
function xAt(W, wx, o = XI) {
  const f = wx / XS, k0 = Math.floor(f), b = Math.floor(k0 / XB), k = k0 - b * XB, fr = f - k0;
  const blk = xBlock(W, b);
  o.shore = blk.shore[k] + (blk.shore[k + 1] - blk.shore[k]) * fr;
  let best = 0, bw = -1;
  for (let t = 0; t < 4; t++) { const v = blk.w[t][k] + (blk.w[t][k + 1] - blk.w[t][k]) * fr; o.w[t] = v; if (v > bw) { bw = v; best = t; } }
  o.t = best;
  return o;
}
const shoreAt = (W, wx) => xAt(W, wx).shore;
// Ground height: under water the bed; beyond the shore the land rises out of the water over a few
// metres (never a step: a heightfield has no face), to a swamp floor just over the water or, on
// the higher ground, a couple of metres up.
const XH = { shore: 0, w: [0, 0, 0, 0], t: 0 };
function heightAt(W, wx, d) {
  const x = xAt(W, wx, XH);
  if (d < x.shore) return LV - 0.8;
  const up = 0.5 + 1.9 * x.w[SECT.HIGH];
  const y = LV - 0.3 + (up + 0.3) * smooth(x.shore, x.shore + 9, d);
  return x.w[SECT.HIGH] > 0.5 ? y + leveeAt(W, wx, d) : y;
}

// ---------------------------------------------------------------------------------------------
// Colours (natural surfaces <= 0.8 a channel)
// ---------------------------------------------------------------------------------------------
const C = {
  water: [0.04, 0.032, 0.02],
  mud: [0.16, 0.13, 0.09],
  floor: [0.07, 0.07, 0.04],
  grass: [0.2, 0.27, 0.1],
  bark: [0.42, 0.38, 0.33], barkDk: [0.17, 0.15, 0.13], barkWet: [0.1, 0.085, 0.065], snag: [0.38, 0.36, 0.33],
  oakBark: [0.3, 0.28, 0.25], oakBarkDk: [0.12, 0.11, 0.1],
  cyLit: [0.33, 0.4, 0.19], cyMid: [0.16, 0.23, 0.1], cyDk: [0.055, 0.08, 0.045],
  rustLit: [0.6, 0.34, 0.13], rustMid: [0.42, 0.22, 0.09], rustDk: [0.2, 0.11, 0.05],
  tuLit: [0.34, 0.46, 0.16], tuMid: [0.18, 0.3, 0.1], tuDk: [0.07, 0.12, 0.05],
  oakLit: [0.24, 0.32, 0.13], oakMid: [0.12, 0.19, 0.08], oakDk: [0.045, 0.07, 0.035],
};
// Spanish moss: silver grey-green, clearly paler than any foliage behind it. [0] the body, [1] the
// mid tone (halved, the shaded strands inside a curtain), [2] the lit strands on the sun's side.
const MOSS = [[0.54, 0.56, 0.49], [0.45, 0.49, 0.41], [0.64, 0.65, 0.58]];
// The live oaks' moss, a cooler grey-green silver: on dry land it hangs in front of a lawn, and under
// the dusk tint the swamp's warmer grey-green would go the colour of dry grass beside it. (It was
// bluer still, and read as frost.)
const MOSS_OAK = [[0.37, 0.41, 0.37], [0.31, 0.35, 0.32], [0.46, 0.5, 0.45]];

// ---------------------------------------------------------------------------------------------
// SPANISH MOSS. A festoon hangs from a point on a limb: strands side by side, each a line of
// elongated splats laid end to end down from the limb (strokes, never blobs), thick and dense at the
// limb and wispy at the tip, the tip pieces greener and fainter (a 4 m festoon at 150 m is 31 px).
// It sways (MOVE.SWAY). The shader (sparkPatch.js, class 12) moves a SWAY piece along the line by
//   lean = h * (0.2 * gust * (1 + 0.7 * mid) * sin(phase) + 0.08 * kick),   and down by 0.35 lean^2 / h,
// where h is what the piece carries in its thin axis (sz * 50): written for a stalk standing on its
// root, h its height above the root, so the foot stays put and the ear travels furthest. The shader
// has no notion of a root above, and with any rootY below the strand (h = y - rootY) the top of a
// hanging strand would swing most and its tip least, or with rootY far below the whole curtain would
// slide sideways as one, limb and all. So every piece here carries instead a share (MSW) of its depth
// below the limb it hangs from: the attachment (depth 0) stays put and the tip swings furthest, which
// is what a hanging strand does, and every strand of a beard swings in the same phase (the phase
// depends on world x, not on height), so a beard bends as one soft curtain. The drop that comes with
// the lean is the wrong way for a pendulum (its tip would rise) but a centimetre or two. Each piece
// is a needle along its own local x (sx long, sy thin; the shader gives the thin z the same sy), so
// it stays a stroke from every angle of a pass. MOVE.FLAG (a flutter in proportion to a piece's own
// size) was the other choice: it would shiver every piece in place, the top as much as the tip.
// ---------------------------------------------------------------------------------------------
const MQ = [];   // strand directions: nearly straight down, a little drift either way
for (let i = 0; i < 9; i++) { const tx = (i - 4) * 0.035, tz = ((i * 5) % 9 - 4) * 0.03; MQ.push(quatXTo(tx, -1, tz)); MQ[i].tx = tx; MQ[i].tz = tz; }
// How far a strand swings. A piece carries MSW of its depth below the limb, so a 4 m beard's tip
// stirs about 0.3 m either way in an ordinary gust, swinging once every two beats, and at the very
// most (a strong gust, the vocals full, a kick) 0.75 m: moss stirring in a swamp's air, not washing on
// a line. (0.85 of the depth, as before, gave up to 1.4 m.)
const MSW = 0.45;
// A festoon (a beard of moss) at a point under a limb: a clot at the limb and ns strands of different
// lengths side by side and one behind another, the middle ones longest so the beard tapers to a
// wisp. Each strand's tone comes from where it hangs in the beard: on the sun's side (-x) and in
// front, pale; behind and on the shaded side, dark grey-green; so a curtain has depth.
// mp.cg, if the caller sets it, is the tree's chorus group: the clot at the limb (the dense head of
// the beard) answers the hats and snares in turns with the other trees' moss, swelling and lighting
// a little, while the strands under it go on swaying.
function festoon(mp, x, y, z, Lf, px, rng, k = 1, tk = 1, pal = MOSS) {
  if (Lf < 0.4) return;
  // (fewer strands as the band's allowance falls: a phone draws as many trees, with thinner beards)
  const ns = Math.max(2, Math.round((px > 14 ? 7 : px > 7 ? 5 : 3) * Math.min(1, Math.sqrt(mp.out.density || 1))));
  const w = (0.3 + 0.13 * Lf) * k;
  const rS = Math.max(0.045, 0.85 / px) * k;
  // the clot of moss at the limb: short, wide, dense (the festoon is thickest where it hangs from)
  const t0 = pal[Math.floor(rng() * 3)], cl = Math.min(0.55, 0.17 * Lf);
  // (a chorus clot keeps a real depth; a swaying one carries its depth below the limb there)
  const cw = Math.max(w * 0.6, rS * 2);
  put(mp, x, y - cl * 0.8, z, cw, cl, mp.cg ? cw * 0.7 : cl * 0.4 * MSW / 50, t0[0] * 0.78, t0[1] * 0.8, t0[2] * 0.76, 0.9, 0, 0, 0, 1, KIND.TREE, mp.cg || SWAY);
  // the beard's body: a soft translucent mass over its upper part, a little behind the strands, so
  // a festoon is a grey-green curtain thinning into strands and not a comb of separate spikes
  const bt = pal[1], bh = Lf * 0.3;
  put(mp, x, y - bh * 1.05, z - w * 0.15, w * 0.62, bh, bh * MSW / 50, bt[0] * 0.82 * tk, bt[1] * 0.84 * tk, bt[2] * 0.8 * tk, 0.45, 0, 0, 0, 1, KIND.TREE, SWAY);
  for (let s = 0; s < ns; s++) {
    const sd = (rng() - 0.5) * 2, bk = (rng() - 0.35) * 1.5;            // side (-1 sunward .. 1 shaded), back (> 0 behind)
    const ox = sd * w * 0.9, oz = bk * w * 0.5;
    const Ls = Lf * (s === 0 ? 1 : (0.3 + 0.7 * rng()) * (1 - 0.4 * Math.abs(sd)));
    const q = MQ[Math.floor(rng() * 9)];
    const np = clamp(Math.ceil(Ls * px / 14), 2, 6);
    // (the image in the water carries every other strand: it is darker and broken by the ripple)
    const p = s & 1 ? (mp.flat || (mp.flat = pen(mp.out, SWAY, false))) : mp;
    const li = clamp(0.62 - 0.32 * sd - 0.45 * bk + 0.25 * (rng() - 0.5), 0, 1);
    const tone = li > 0.5 ? mix3(pal[0], pal[2], (li - 0.5) * 2) : mix3(mul3(pal[1], 0.5), pal[1], li * 2);
    const kv = (0.92 + 0.14 * rng()) * tk;
    const sl = (Ls / np) * 0.64;
    const wig = rS * 0.7;
    for (let j = 0; j < np; j++) {
      const t = (j + 0.5) / np, dep = t * Ls;
      const r = rS * (1.3 - 0.7 * t);
      const kk = kv * (1.04 - 0.24 * t);
      put(p, x + ox + q.tx * dep + (rng() - 0.5) * wig, y - dep, z - oz - q.tz * dep, Math.max(sl, r * 1.6), r, dep * MSW / 50,
        tone[0] * kk * (1 - 0.07 * t), tone[1] * kk, tone[2] * kk * (1 - 0.12 * t), 0.95 - 0.45 * t, q[0], q[1], q[2], q[3], KIND.TREE, SWAY);
    }
  }
}
// A moss pen for a tree: swaying, its clots on the tree's chorus group (one of eight, by its seed).
function mossPen(out, seed, mir) { const p = pen(out, SWAY, mir); p.cg = chorus((seed >>> 7) & 7); return p; }

// ---------------------------------------------------------------------------------------------
// TREES. Each tree is drawn whole from its own world rng, so its halves meet at a chunk border.
// Sizes follow the distance: px, the pixels a metre at the tree, sets the leaf splats (about 7 px
// across), the moss strands' thickness and the pieces' lengths. Every splat of a tree (trunk,
// limbs, leaves) carries the tree's one grove group; its moss sways instead.
// ---------------------------------------------------------------------------------------------
// Splat size factor for the budget: coarser as a band's allowance falls. (Taken from the band's own
// out, never a module variable: the engine runs several bands' generators interleaved.)
const dkOf = (out) => Math.pow(out.density || 1, -0.3);
// A pad of feathery foliage: two to four lumps run together, each a cloud of flat leaf strokes
// (long, thin, lying level at random turns) lit on top and dark beneath, ragged at the edge.
function leafPad(tp, x, y, d, rx, ry, rz, s, lit, mid, dk, rng, nMax = 160) {
  const nAll = clamp(Math.round(1.9 * rx * rz / (s * s) + 1.0 * rx * ry / (s * s)), 3, nMax);
  const lumps = nAll < 10 ? 1 : 2 + Math.floor(rng() * 3);
  for (let L = 0; L < lumps; L++) {
    const lx = lumps === 1 ? 0 : (rng() - 0.5) * rx * 1.1, ly = lumps === 1 ? 0 : (rng() - 0.6) * ry * 0.7, lz = lumps === 1 ? 0 : (rng() - 0.5) * rz * 0.8;
    const k0 = lumps === 1 ? 1 : 0.5 + 0.25 * rng();
    const ax = rx * k0, ay = ry * (0.8 + 0.4 * rng()), az = rz * k0, n = Math.max(2, Math.round(nAll / lumps));
    for (let i = 0; i < n; i++) {
      let ux = rng() * 2 - 1, uy = rng() * 2 - 1, uz = rng() * 2 - 1;
      const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
      if (uz < -0.2 && rng() < 0.6) uz = -uz;
      const rad = Math.pow(rng(), 0.6) * 1.12;
      const v = clamp(0.5 + 0.55 * uy * rad + 0.12 * uz - 0.12 * ux + 0.15 * (ly / (ry + 0.01)), 0, 1);
      const c = v > 0.5 ? mix3(mid, lit, (v - 0.5) * 2) : mix3(dk, mid, v * 2);
      const k = 0.8 + 0.35 * rng(), q = LEAFQ[Math.floor(rng() * 32)], ss = s * (0.6 + 0.9 * rng());
      put(tp, x + lx + ux * ax * rad, y + ly + uy * ay * rad, -(d - lz - uz * az * rad), ss * 1.6, ss * 0.36, ss * 0.75, c[0] * k, c[1] * k, c[2] * k, 1, q[0], q[1], q[2], q[3], KIND.TREE);
    }
  }
}
// A straight piece of limb from a to b (chunk-local x, y, distance), r thick, as needles.
function limbSeg(tp, ax, ay, ad, bx, by, bd, r, c, px) {
  const dx = bx - ax, dy = by - ay, dz = -(bd - ad), len = Math.hypot(dx, dy, dz) || 1e-6;
  const q = quatXTo(dx / len, dy / len, dz / len);
  const n = clamp(Math.ceil(len * px / 14), 1, 8), sl = (len / n) * 0.55;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    put(tp, ax + dx * t, ay + dy * t, -ad + dz * t, Math.max(sl, r), r, r, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], KIND.TREE);
  }
}
// A trunk from y0 to y1, radius r0 at the foot to r1 at the top: a lit and a shaded side.
function trunk(tp, x, d, y0, y1, r0, r1, lit, dk, px) {
  const len = Math.max(0.9, 12 / px), n = clamp(Math.ceil((y1 - y0) / len), 1, 24), sl = ((y1 - y0) / n) * 0.62;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, y = y0 + (y1 - y0) * t, r = Math.max(r0 + (r1 - r0) * t, 0.6 / px);
    put(tp, x - 0.28 * r, y, -(d - 0.2 * r), r * 0.72, Math.max(sl, r), r * 0.72, lit[0], lit[1], lit[2], 1, 0, 0, 0, 1, KIND.TREE);
    put(tp, x + 0.36 * r, y, -d, r * 0.6, Math.max(sl, r), r * 0.7, dk[0], dk[1], dk[2], 1, 0, 0, 0, 1, KIND.TREE);
  }
}
// The flared, fluted foot of a cypress or the swollen one of a tupelo, from the water up hb metres.
function buttress(tp, x, d, y0, hb, R, flare, px, rng) {
  const steps = clamp(Math.ceil(hb * px / 10), 2, 5), nf = px > 6 ? 7 : 4;
  for (let k = 0; k < steps; k++) {
    const t = (k + 0.5) / steps, rr = R * (1 + flare * (1 - t) * (1 - t)), y = y0 + hb * t;
    for (let f = 0; f < nf; f++) {
      const a = (f / nf) * Math.PI * 2 + 0.4 * k;
      const ca = Math.cos(a), sa = Math.sin(a);
      const lt = clamp(0.55 - 0.45 * ca + 0.3 * sa, 0.1, 1) * (0.55 + 0.45 * t);
      const c = mix3(C.barkWet, C.bark, lt);
      put(tp, x + ca * rr * 0.62, y, -(d - sa * rr * 0.62), rr * 0.45, (hb / steps) * 0.75, rr * 0.45, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.TREE);
    }
  }
}
// Cypress knees: small grey cones out of the water round the foot.
function knees(tp, x, d, R, n, px, rng) {
  if (px < 3.5) return;
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, rr = R * (2.2 + 3 * rng()), h = 0.25 + 0.55 * rng();
    const kx = x + Math.cos(a) * rr, kd = d - Math.sin(a) * rr;
    const c = mix3(C.barkWet, C.bark, 0.4 + 0.4 * rng());
    put(tp, kx, LV + h * 0.4, -kd, 0.1 + 0.08 * h, h * 0.45, 0.1 + 0.08 * h, c[0] * 0.8, c[1] * 0.8, c[2] * 0.8, 1, 0, 0, 0, 1, KIND.TREE);
    put(tp, kx, LV + h * 0.82, -kd, 0.05 + 0.04 * h, h * 0.22, 0.05 + 0.04 * h, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.TREE);
  }
}

// Bald cypress standing in the water: a fluted buttress at the waterline, knees round it, a tall
// straight grey trunk, a few crooked limbs near the top carrying flat feathery pads (a flat-topped
// old tree), moss hanging from every limb and from under the pads.
function* cypress(out, x, d, t, mir) {
  const rng = t.rng, px = PXM / d;
  const s = clamp(5.5 / px, 0.16, 3) * dkOf(out);
  const H = t.H, R = 0.24 + 0.02 * H, y0 = t.y != null ? t.y : LV;
  const tp = pen(out, grove(t.g), mir), mp = mossPen(out, t.seed || 0, mir);
  const ml = t.mossLen || 1, mFloor = y0 + (ml > 1.5 ? 0.05 : 0.6);
  const rust = t.rust;
  const dead = !!t.dead;   // a dead snag: bleached, no leaves, its limbs and moss only
  const lit = rust ? C.rustLit : C.cyLit, mid = rust ? C.rustMid : C.cyMid, dk = rust ? C.rustDk : C.cyDk;
  const hb = 1.6 + 0.07 * H;
  buttress(tp, x, d, y0, hb, R, 1.7, px, rng);
  if (y0 < LV + 0.5) knees(tp, x, d, R, 3 + Math.floor(rng() * 6), px, rng);
  const yT = y0 + H * 0.86;
  trunk(tp, x, d, y0 + hb * 0.8, yT, R, R * 0.55, dead ? C.snag : C.bark, C.barkDk, px);
  if (out.due()) yield;
  const nL = 4 + Math.floor(H / 7) + Math.floor(rng() * 2) + (dead ? 2 : 0);
  const a0 = rng() * 6.28;
  const pads = [];
  for (let k = 0; k < nL; k++) {
    const f = (k + rng() * 0.6) / nL;
    const yk = y0 + H * (0.42 + 0.44 * f);
    const a = a0 + k * 2.4 + (rng() - 0.5) * 0.6;
    const L = H * (0.2 + 0.16 * rng()) * (1.15 - 0.5 * f);
    const ca = Math.cos(a), sa = Math.sin(a);
    const e1 = 0.25 + 0.3 * rng(), a2 = a + (rng() - 0.5) * 0.8, e2 = -0.05 + 0.2 * rng();
    const l1 = L * 0.45, l2 = L * 0.55;
    const p1x = x + ca * l1, p1y = yk + e1 * l1, p1d = d - sa * l1 * 0.8;
    const p2x = p1x + Math.cos(a2) * l2, p2y = p1y + e2 * l2, p2d = p1d - Math.sin(a2) * l2 * 0.8;
    const rl = Math.max(R * (dead ? 0.5 : 0.38), 0.7 / px);
    limbSeg(tp, x, yk, d, p1x, p1y, p1d, rl, dead ? C.snag : C.bark, px);
    limbSeg(tp, p1x, p1y, p1d, p2x, p2y, p2d, rl * 0.65, mix3(dead ? C.snag : C.bark, C.barkDk, 0.3), px);
    // the shaded inside of the crown over the inner limb: a dark mass of foliage just above it, so
    // the moss hanging there has dark behind it and not the sky (a living mossy tree only)
    if (!dead && t.moss > 0.5) {
      const mx = (x + p1x) / 2, my = (yk + p1y) / 2 + 0.6, md = (d + p1d) / 2 + 0.6;
      leafPad(tp, mx, my, md, Math.max(0.6, l1 * 0.5), 0.5, 0.9, s, C.cyMid, C.cyDk, mul3(C.cyDk, 0.6), rng, 40);
    }
    // tufts along the outer part of the limb, each a little to one side and above it: the crown is
    // broken, with sky between the tufts, flat on top
    const tstep = 0.9 + 0.14 * L;
    for (let u = L * 0.3 + rng() * tstep * 0.5; u < L + 0.3; u += tstep * (0.75 + 0.5 * rng())) {
      let mx, my, md;
      if (u < l1) { const v = u / l1; mx = x + (p1x - x) * v; my = yk + (p1y - yk) * v; md = d + (p1d - d) * v; }
      else { const v = Math.min(1, (u - l1) / l2); mx = p1x + (p2x - p1x) * v; my = p1y + (p2y - p1y) * v; md = p1d + (p2d - p1d) * v; }
      const side = (rng() - 0.5) * 3.2;
      pads.push([mx - sa * side, my + 0.1 + 0.9 * rng(), md - ca * side * 0.8, (0.5 + 0.1 * L) * (0.6 + 0.7 * rng())]);
    }
    // moss along the limb: a beard every 0.8 m or so (closer on a snag, which is all moss), of
    // lengths from 1 to 6 m, a few long ones among many short
    if (t.moss > 0) {
      const step = Math.max(dead ? 0.9 : 0.8, 6 / px);
      for (let u = 0.4; u < L; u += step * (0.8 + 0.4 * rng())) {
        const ft = u / L;
        let mx, my, md;
        if (u < l1) { const v = u / l1; mx = x + (p1x - x) * v; my = yk + (p1y - yk) * v; md = d + (p1d - d) * v; }
        else { const v = (u - l1) / l2; mx = p1x + (p2x - p1x) * v; my = p1y + (p2y - p1y) * v; md = p1d + (p2d - p1d) * v; }
        const r1 = rng(), r2 = rng();
        if (r1 > t.moss * (0.6 + 0.35 * ft)) continue;
        const Lf = Math.min(my - rl - mFloor, (0.8 + 3.6 * Math.pow(r2, 1.3)) * 1.4 * (0.6 + 0.4 * t.moss) * ml);
        festoon(mp, mx, my - rl, -md, Lf, px, rng, t.mk || 1);
        if (out.due()) yield;
      }
    }
    if (out.due()) yield;
  }
  // the flat top: a few tufts round the head of the trunk, level with each other
  const nt = 3 + Math.floor(rng() * 3);
  for (let k = 0; k < nt; k++) {
    const a = rng() * 6.28, rr = 0.1 * H * Math.sqrt(rng());
    pads.push([x + Math.cos(a) * rr, yT + 0.2 + 0.5 * rng(), d - Math.sin(a) * rr * 0.8, 0.7 + 0.05 * H * (0.7 + 0.6 * rng())]);
  }
  if (dead) return;
  for (const [cx, cy, cd, pr] of pads) {
    leafPad(tp, cx, cy, cd, pr, 0.3 + 0.28 * pr, pr * 0.85, s, lit, mid, dk, rng);
    // moss under the tuft
    if (t.moss > 0) {
      const nm = Math.round(t.moss * (0.9 + pr * 0.7) + rng() * 0.6);
      for (let m = 0; m < nm; m++) {
        const ox = (rng() - 0.5) * pr * 1.4, oz = (rng() - 0.5) * pr;
        const yy = cy - 0.3 - 0.2 * pr;
        const Lf = Math.min(yy - mFloor, (1 + 2.8 * Math.pow(rng(), 0.9)) * 1.4 * ml);
        festoon(mp, cx + ox, yy, -(cd - oz), Lf, px, rng);
        if (out.due()) yield;
      }
    }
    if (out.due()) yield;
  }
}

// Water tupelo beside the cypress: a swollen bottle-shaped foot, a straighter, slighter trunk, short
// upswept limbs and a rounder, brighter, more open crown of broad leaves; less moss.
function* tupelo(out, x, d, t, mir) {
  const rng = t.rng, px = PXM / d;
  const s = clamp(5 / px, 0.15, 2.8) * dkOf(out);
  const H = t.H, R = 0.2 + 0.016 * H, y0 = t.y != null ? t.y : LV;
  const tp = pen(out, grove(t.g), mir), mp = mossPen(out, t.seed || 0, mir);
  const ml = t.mossLen || 1, mFloor = y0 + (ml > 1.5 ? 0.05 : 0.6);
  buttress(tp, x, d, y0, 2.4, R, 2.4, px, rng);
  const yT = y0 + H * 0.8;
  trunk(tp, x, d, y0 + 2, yT, R, R * 0.6, mix3(C.bark, [0.5, 0.47, 0.42], 0.3), C.barkDk, px);
  const nL = 4 + Math.floor(rng() * 3), a0 = rng() * 6.28;
  const tufts = [];
  for (let k = 0; k < nL; k++) {
    const yk = y0 + H * (0.5 + 0.3 * (k / nL)), a = a0 + k * 2.4, L = H * (0.14 + 0.1 * rng());
    const ex = x + Math.cos(a) * L, ey = yk + L * (0.6 + 0.4 * rng()), ed = d - Math.sin(a) * L * 0.8;
    limbSeg(tp, x, yk, d, ex, ey, ed, Math.max(R * 0.32, 0.6 / px), C.bark, px);
    tufts.push([ex, ey + 0.3, ed, 1 + 0.07 * H * (0.7 + 0.6 * rng())]);
    if (t.moss > 0 && rng() < t.moss) festoon(mp, (x + ex) / 2, (yk + ey) / 2, -(d + ed) / 2, Math.min((yk + ey) / 2 - mFloor, (1 + 2.4 * rng()) * 1.4 * ml), px, rng);
    if (out.due()) yield;
  }
  tufts.push([x, yT + 0.8, d, 1.4 + 0.08 * H]);
  for (const [cx, cy, cd, pr] of tufts) {
    leafPad(tp, cx, cy, cd, pr, pr * 0.75, pr * 0.85, s, C.tuLit, C.tuMid, C.tuDk, rng, 120);
    if (t.moss > 0 && rng() < t.moss * 0.8) festoon(mp, cx + (rng() - 0.5) * pr, cy - pr * 0.6, -cd, Math.min(cy - pr * 0.6 - mFloor, (0.8 + 2 * rng()) * 1.4 * ml), px, rng);
    if (out.due()) yield;
  }
}

// Southern live oak on the higher ground: a short massive trunk, enormous limbs reaching out nearly
// level and dipping toward the ground at their ends, a low, wide, dark evergreen crown of clumps
// along them, and the moss in curtains from every limb under it (the Oak Alley look).
//   t.W: the crown's half spread (9 to 16 m); t.H: its height (10 to 15 m); t.y: the ground
function* liveOak(out, x, d, t, mir) {
  const rng = t.rng, px = PXM / d;
  const s = clamp(8.5 / px, 0.25, 3.5) * dkOf(out);
  const H = t.H, Rw = t.W, y0 = t.y;
  // How it must read from 50 to 120 m: a short, very thick, near-black trunk with 2.5 to 3.5 m of it
  // bare; a few enormous dark limbs sweeping out almost level 10 to 18 m, sinuous, some dipping
  // toward the ground at their ends, seen against the light BELOW the crown; the crown a broad dome
  // ABOVE the limbs, with daylight between it and the ground at the sides; the moss hanging from the
  // limbs and the crown's underside in separate festoons of very different lengths, in the open air,
  // against the deep shade under the tree (painted on the ground, and a dark interior behind).
  const R = 0.8 + 0.02 * Rw, ht = (t.ht || 4.2) + 1.4 * rng();
  const tp = pen(out, grove(t.g), mir), mp = mossPen(out, t.seed || 0, mir), sh = pen(out, STILL, false);
  // (the moss never reaches the lawn: a beard whose tip touches the grass reads as a tuft of dry
  // grass standing on it, which is what the first oaks looked like on a real screen)
  // (an oak on an island in the water may trail its moss down to the mud)
  const ml = t.mossLen || 1, mFloor = y0 + (ml > 1.5 ? 0.1 : t.isle ? 0.5 : Math.max(1.5, t.mossFloor || 1.5));
  const BARK = [0.075, 0.065, 0.055], BARK_LIT = [0.16, 0.14, 0.12];
  // the shade on the ground under the crown, and the dark of the tree's interior behind the limbs
  for (let k = 0; k < 26; k++) {
    const a = rng() * 6.28, rr = Math.sqrt(rng()) * Rw * 0.85, gx = x + Math.cos(a) * rr, gd = d - Math.sin(a) * rr * 0.8;
    const gs = Math.max(1.6, Rw * 0.22), kk = 0.8 + 0.4 * rng();
    put(sh, gx, y0 + 0.3, -gd, gs * 1.3, 0.08, gs, 0.035 * kk, 0.045 * kk, 0.025 * kk, 0.95, 0, 0, 0, 1, KIND.GROUND);
  }
  // the deep shade inside the tree, behind the trunk and the moss: from a metre over the lawn up into
  // the crown, over the middle of the spread (the sides stay open, daylight under the limbs' ends).
  // The moss's curtains hang in front of it, pale on dark.
  for (let k = 0; k < 9; k++) {
    const ox = ((k + 0.5) / 9 - 0.5) * Rw * 0.95 + (rng() - 0.5) * 1.2, top = y0 + ht + 1.2 + 1.2 * rng(), bot = y0 + 0.9 + 0.6 * rng() + Math.abs(ox) / Rw * 2.2;
    const kk = 0.8 + 0.4 * rng();
    put(tp, x + ox, (top + bot) / 2, -(d + Rw * (0.2 + 0.15 * rng())), Rw * 0.1 + 0.6, (top - bot) / 2, 1.4, 0.04 * kk, 0.05 * kk, 0.032 * kk, 0.72, 0, 0, 0, 1, KIND.TREE);
  }
  // the trunk: thick, near black, its lit side a little lighter
  trunk(tp, x, d, y0 - 0.2, y0 + ht + 0.9, R * 1.3, R, BARK_LIT, BARK, px);
  const clumps = [], hangs = [];
  const nL = 5 + Math.floor(rng() * 3), a0 = rng() * 6.28;
  for (let k = 0; k < nL; k++) {
    const a = a0 + (k / nL) * 6.28 + (rng() - 0.5) * 0.5, L = Rw * (0.7 + 0.35 * rng());
    const ca = Math.cos(a), sa = Math.sin(a) * 0.85;
    const ys = y0 + ht + 0.3 * rng();
    const dips = rng() < 0.35;
    // (sinuous: up, down, up a little; the end sweeping down, or right down toward the ground)
    const hs = [0, 0.9 + 0.6 * rng(), 0.6 + 0.8 * rng(), 1.2 + 0.8 * rng(), 0, 0];
    hs[4] = hs[3] - 0.5 - rng();
    hs[5] = dips ? -(ys - y0) + 0.8 + 0.8 * rng() : hs[4] - 0.8 - 1.2 * rng();
    const wig = (rng() - 0.5) * 0.5;
    let px0 = x, py0 = ys, pd0 = d;
    // (a limb of a metre and more read as a brown wall under the crown: half that, tapering)
    const rl0 = Math.max(R * 0.38, 1.1 / px);
    for (let j = 1; j <= 5; j++) {
      const f = j / 5, aa = a + wig * Math.sin(j * 1.7);
      const px1 = x + Math.cos(aa) * L * f, py1 = ys + hs[j], pd1 = d - Math.sin(aa) * 0.85 * L * f;
      // (the limbs a weathered grey-brown, lit on top: near black, they vanished into the dark
      // inside the tree and the moss seemed to hang from nothing)
      limbSeg(tp, px0, py0, pd0, px1, py1, pd1, Math.max(rl0 * (1 - 0.15 * j), 0.9 / px), mix3(BARK_LIT, C.oakBark, j < 3 ? 0.45 : 0.25), px);
      // festoons along it: separate, every two metres or so, the limb showing between them; none
      // where the limb has come down within three metres of the lawn
      const segL = Math.hypot(px1 - px0, py1 - py0, pd1 - pd0), step = Math.max(2, 10 / px);
      for (let u = rng() * step; u < segL; u += step * (0.8 + 0.6 * rng())) {
        const r1 = rng(), v = u / segL, hy = py0 + (py1 - py0) * v - rl0 * 0.6;
        if (r1 > t.moss || hy < y0 + 3.2) continue;
        hangs.push([px0 + (px1 - px0) * v, hy, pd0 + (pd1 - pd0) * v]);
      }
      if (j >= 2 && j <= 4) clumps.push([px1, ys + Math.max(hs[j], 1) + 3.4 + 1.6 * rng(), pd1, 2.6 + 0.12 * Rw * (0.7 + 0.6 * rng())]);
      px0 = px1; py0 = py1; pd0 = pd1;
    }
    if (out.due()) yield;
  }
  // the crown: a broad dome over the limbs
  const top = y0 + H;
  for (let k = 0; k < 5; k++) {
    const a = rng() * 6.28, rr = Rw * 0.4 * Math.sqrt(rng());
    clumps.push([x + Math.cos(a) * rr, top - 3 - 1.5 * rng(), d - Math.sin(a) * rr * 0.8, 3 + 0.13 * Rw]);
  }
  for (const [cx, cy, cd, pr] of clumps) {
    const yy = Math.max(Math.min(cy, top - pr * 0.5), y0 + ht + 2.6 + pr * 0.4);
    leafPad(tp, cx, yy, cd, pr, pr * 0.5, pr * 0.85, s, C.oakLit, C.oakMid, C.oakDk, rng, 90);
    // (curtains from the shaded underside of the clumps toward the crown's rim, beyond the limbs)
    for (let m = 0; m < 2; m++) {
      const r1 = rng(), ox = (rng() - 0.5) * pr * 1.2, od = (rng() - 0.3) * pr;
      if (t.moss > 0 && r1 < 0.6 * t.moss && Math.abs(cx + ox - x) > Rw * 0.35) hangs.push([cx + ox, yy - pr * 0.42, cd - od]);
    }
    if (out.due()) yield;
  }
  // the moss: lengths from 1 to 5.5 m (drawn 1.3 times over), never a fringe of one length
  for (const [hx, hy, hd] of hangs) {
    const Lf = Math.min(hy - mFloor, (0.8 + 4.6 * Math.pow(rng(), 1.4)) * 1.3 * ml);
    festoon(mp, hx, hy, -hd, Lf, px, rng, 0.9 * (t.mk || 1), 1, MOSS_OAK);
    if (out.due()) yield;
  }
  if (out.due()) yield;
}

// A tree far off or in the back rows of the swamp forest, in a dozen splats: a thin trunk, a
// crown of two or three lumps (flat-topped for a cypress, rounder for the rest, a live oak low and
// wide), each a shaded body under a lit cap, and two to four pale strokes of moss under it.
//   sp: 0 cypress, 1 tupelo / hardwood, 2 live oak
function cheapTree(tp, mp, x, d, y0, H, sp, rng, mossK = 1, rust = false, trunkToo = true) {
  const px = PXM / d;
  const w = sp === 2 ? H * 1.5 : sp === 0 ? H * 0.62 : H * 0.5;
  const tr = Math.max(0.3, 0.9 / px), th = sp === 2 ? 3 : H * 0.72;
  const bc = sp === 0 ? C.bark : C.oakBark;
  if (trunkToo && d < 800) put(tp, x, y0 + th * 0.4, -d, tr, th * 0.4, tr, bc[0] * 0.5, bc[1] * 0.5, bc[2] * 0.5, 1, 0, 0, 0, 1, KIND.TREE);
  const lit = sp === 0 ? (rust ? C.rustLit : C.cyLit) : sp === 1 ? C.tuLit : C.oakLit;
  const mid = sp === 0 ? (rust ? C.rustMid : C.cyMid) : sp === 1 ? C.tuMid : C.oakMid;
  // (two tiers: a flat-topped head of three lumps and two wider, darker ones under it, so the
  // crown fills the top half of the tree and is never a disc on a stick)
  const nl = 5;
  const flat = sp === 0 ? 0.42 : sp === 2 ? 0.45 : 0.65;
  for (let k = 0; k < nl; k++) {
    const low = k >= 3, kk0 = low ? k - 3 : k;
    const rx = w * (low ? 0.4 : 0.32) * (0.8 + 0.4 * rng()), ry = rx * flat * (low ? 1.2 : 1);
    const cx = x + (low ? (kk0 - 0.5) * w * 0.45 : (kk0 - 1) * w * 0.3) + (rng() - 0.5) * w * 0.15;
    const cy = low ? y0 + H * (sp === 2 ? 0.5 : 0.62) + rng() * H * 0.08 : y0 + H - ry * (1 + (sp === 0 ? 0.6 * rng() : 0.3 + rng()));
    const cd = d + (rng() - 0.5) * w * 0.3;
    const kk = (0.8 + 0.35 * rng()) * (low ? 0.75 : 1);
    put(tp, cx, cy, -cd, rx, ry, rx * 0.8, mid[0] * kk * 0.75, mid[1] * kk * 0.75, mid[2] * kk * 0.75, 1, 0, 0, 0, 1, KIND.TREE);
    put(tp, cx - rx * 0.12, cy + ry * 0.45, -(cd - rx * 0.2), rx * 0.7, ry * 0.55, rx * 0.5, lit[0] * kk, lit[1] * kk, lit[2] * kk, 1, 0, 0, 0, 1, KIND.TREE);
  }
  // moss: a veil of grey-green strokes hanging under the dark crown, side by side across its width,
  // of different lengths, the lit ones in front of shaded ones, so from 300 to 800 m a mossy tree
  // still reads as mossy (each stroke at least a pixel and a half wide there)
  const nm = Math.round((sp === 2 ? 6 : 4 + 3 * rng()) * mossK);
  const mr = Math.max(0.2, 1.3 / px);
  const top = y0 + H - w * flat * (sp === 2 ? 1.2 : 0.9);
  for (let m = 0; m < nm; m++) {
    const L = (1.8 + 3.4 * rng()) * 1.4, mx = x + ((m + 0.5) / nm - 0.5) * w * 0.85 + (rng() - 0.5) * w * 0.12;
    const back = m & 1, tone = back ? mul3(MOSS[1], 0.62) : MOSS[m % 4 === 0 ? 2 : 0];
    put(mp, mx, top - L * 0.5, -(d - w * (back ? 0.05 : 0.22)), mr, L * 0.5, L * 0.5 * MSW / 50, tone[0] * 0.9, tone[1] * 0.9, tone[2] * 0.9, 0.85, 0, 0, 0, 1, KIND.TREE, SWAY);
  }
}

// ---------------------------------------------------------------------------------------------
// The surface fill: the water's veil over the mirror world, and the ground beyond the shore, one
// splat per sample, so the band is covered and the count lands. Distances follow d^-power.
// ---------------------------------------------------------------------------------------------
// Reflectance of still water at the angle the eye looks down at it (Schlick), bent toward the
// mirror (a picture, not a simulation): near the trestle the eye looks down into black water;
// from about 40 m out it is a mirror.
function fresnel(d) {
  const s = EYE / Math.hypot(EYE, d), m = 1 - s, m2 = m * m;
  const R = 0.02 + 0.98 * m2 * m2 * m;
  return 0.22 + 0.78 * Math.pow(R, 0.5);
}
function golden(i, n, rng) { const k = Math.floor(((i * 0.6180339887498949) % 1) * n); return (k + rng()) / n; }
const XF = { shore: 0, w: [0, 0, 0, 0], t: 0 };
function* fillSurface(ctx, out, W, opts = {}) {
  out.limit = Infinity;
  const n = Math.floor(opts.n != null ? opts.n : out.left());
  if (n <= 0) return;
  const rng = ctx.rng, L = ctx.length;
  const dn = opts.dNear != null ? opts.dNear : ctx.zNear, df = opts.dFar != null ? opts.dFar : ctx.zFar;
  const p = opts.power != null ? opts.power : 1.5, cover = opts.cover || 3;
  const minR = opts.minR || 0.0015, maxR = opts.maxR || 0.08;
  const a1 = 1 - p;
  const A = Math.pow(dn, a1), B = Math.pow(df, a1), Z = (B - A) / a1;
  const sample = (u) => Math.pow(A + u * (B - A), 1 / a1);
  const target = out.n + n;
  for (let i = 0; out.n < target && i < n * 2; i++) {
    const d = sample(golden(i, n, rng)), x = rng() * L, wx = ctx.x0 + x;
    const xi = xAt(W, wx, XF);
    const dens = (n * Math.pow(d, -p) / Z) / L;
    const r = clamp(Math.sqrt(cover / (Math.PI * dens)), minR * d, maxR * d);
    const ax = 0.8 + 0.5 * rng();
    if (d < xi.shore) {
      // the veil: Fresnel's law spread over the splats that overlap at a point (about twice the
      // cover), divided by how many more overlap on the screen than on the water when seen at a
      // graze, or the far water turns into an opaque band
      // (dark ripples: bands drawn out along the line where the veil is thicker, and broad calm
      // patches where it is thinner and the sky's brightness comes through)
      const rip = noise2(wx / (5 + 0.12 * d), d / (0.9 + 0.025 * d), W.ws + 33), calm = noise2(wx / 60, d / 30, W.ws + 34);
      const R = fresnel(d), sn = EYE / d;
      const a = clamp(-Math.log(Math.max(0.02, R)) / (2 * cover) * (0.7 * sn / Math.hypot(0.012, 0.7 * sn)) * (0.5 + 1.1 * rip) * (1.25 - 0.5 * calm), 0.016, 1);
      const k = 0.85 + 0.3 * rng();
      out(x, LV, -d, r * 1.4 * ax, r * 0.012, r * 0.7, C.water[0] * k, C.water[1] * k, C.water[2] * k, a, 0, 0, 0, 1, KIND.GROUND);
    } else {
      const y = W.H(wx, d);
      const hi = xi.w[SECT.HIGH], m = noise2(wx / 5, d / 4, W.ws + 31);
      // (the higher ground's grass in broad patches as well: rough dark pasture, mown pale lawn and
      // dry straw-coloured ground, tens of metres across, or half the frame is one olive slab)
      const br = noise2(wx / 48, d / 26, W.ws + 35), dry = noise2(wx / 130, d / 60, W.ws + 36);
      const gr = mix3(mix3(mix3(C.grass, [0.34, 0.36, 0.17], m), [0.11, 0.2, 0.07], smooth(0.52, 0.2, br) * 0.75), [0.46, 0.42, 0.22], smooth(0.6, 0.85, dry) * 0.7);
      let c = mix3(mix3(C.floor, C.mud, smooth(xi.shore + 4, xi.shore, d) * 0.7), gr, hi);
      // (what lies on the higher ground is painted into the fill as well as drawn on it: a road or a
      // field's floor laid only as thin splats on top is hidden by these discs)
      if (hi > 0.6 && d < FD1 + 4 && d > YD0 - 1.5) c = hiPaint(W, wx, d, c, hi);
      const k = 0.9 + 0.2 * rng();
      // (bigger than the water's: opaque ground seen at a graze leaves holes between round splats)
      const rl = r * 1.4, sy = Math.min(rl * 0.25, 0.3 + 0.002 * d);
      out(x, y + sy * 0.3, -d, rl * ax, sy, rl * (1.8 - ax), c[0] * k, c[1] * k, c[2] * k, 1, 0, 0, 0, 1, KIND.GROUND);
    }
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// Tree clumps in the water: world cells along the line, each maybe an island of cypress and
// tupelo, a line of them, or a lone tree, with open water between.
// ---------------------------------------------------------------------------------------------
// (the third series is the near one: a big moss-hung cypress or two, or a small island of them, every
// 60 m or so of the line at 50 to 130 m, so every view has two or three filling a third to half of
// the window's height, with open water between)
const CLUMPS = [{ cell: 95, salt: 61, dLo: 45, dHi: 230 }, { cell: 150, salt: 62, dLo: 200, dHi: 480 }, { cell: 62, salt: 63, dLo: 50, dHi: 130, hero: true }];
function clumpOf(W, s, i) {
  return cache(W, 10 + s, i, () => {
    const S = CLUMPS[s], r = makeRng(hashInts(W.ws, S.salt, i));
    const wx = (i + 0.15 + 0.7 * r()) * S.cell;
    const xi = xAt(W, wx, { shore: 0, w: [0, 0, 0, 0], t: 0 });
    const p = S.hero ? 0.9 * xi.w[SECT.SWAMP] + 0.8 * xi.w[SECT.RIVER] + 0.75 * xi.w[SECT.BAYOU] : 0.92 * xi.w[SECT.SWAMP] + 0.45 * xi.w[SECT.RIVER] + 0.3 * xi.w[SECT.BAYOU];
    if (r() > p) return null;
    const dMax = Math.min(S.dHi, xi.shore - (S.hero ? 25 : 35));
    if (dMax < S.dLo + 10) return null;
    const d = S.dLo + Math.pow(r(), 1.2) * (dMax - S.dLo);
    const u = r();
    const type = S.hero ? (u < 0.4 ? 'island' : 'lone') : u < 0.55 ? 'island' : u < 0.8 ? 'lone' : 'line';
    const n = S.hero ? (type === 'island' ? 3 + Math.floor(r() * 2) : 1 + (r() < 0.3 ? 1 : 0)) : type === 'island' ? 4 + Math.floor(r() * 7) : type === 'lone' ? 1 + Math.floor(r() * 2) : 3 + Math.floor(r() * 4);
    const rx = type === 'island' ? (S.hero ? 6 + 4 * r() : 8 + 14 * r()) : 4, rd = type === 'island' ? (S.hero ? 4 + 3 * r() : 5 + 9 * r()) : 3;
    const trees = [];
    for (let k = 0; k < n; k++) {
      let tx, td;
      if (type === 'line') { tx = wx + (k - (n - 1) / 2) * (7 + 5 * r()); td = d + (r() - 0.5) * 8; }
      else { const a = r() * 6.28, rr = Math.sqrt(r()); tx = wx + Math.cos(a) * rx * rr; td = d + Math.sin(a) * rd * rr; }
      const sp = r() < (S.hero ? 0.85 : 0.72) ? 'cypress' : 'tupelo';
      const centre = Math.max(0, 1 - Math.hypot((tx - wx) / (rx + 1), (td - d) / (rd + 1)));
      const H = S.hero ? (sp === 'cypress' ? 23 + 8 * r() : 15 + 4 * r()) : sp === 'cypress' ? 14 + 10 * r() + 5 * centre : 10 + 6 * r();
      trees.push({ wx: tx, d: td, sp, H, seed: hashInts(W.ws, S.salt + 100, i, k), rust: sp === 'cypress' && r() < 0.07, moss: S.hero ? 0.9 + 0.1 * r() : 0.65 + 0.35 * r(),
        g: (sp === 'cypress' ? 0 : 1) + (hashInts(W.ws, 77, Math.floor(tx / 3), Math.floor(td / 3)) & 1) * 2 });
    }
    return { wx, d, type, rx, rd, trees };
  });
}
// (all or nothing: a tree cut off part-drawn by the band's allowance is a bare pole. What it costs,
// about, by its kind and distance: the moss is most of it)
function treeCost(t) { const k = (t.sp === 'oak' ? 3 : t.sp === 'cypress' ? 1.3 : 0.8) * (t.mk || 1); return k * 1.6e5 / (t.d + 40) * (t.mir === false ? 0.6 : 1); }
function* drawTree(ctx, out, W, t, mir = true) {
  if (out.n + treeCost(t) > out.limit) return;
  if (t.wx < ctx.x0 - 40 || t.wx > ctx.x0 + ctx.length + 40) return;
  const x = t.wx - ctx.x0;
  const tt = { ...t, rng: makeRng(t.seed) };
  if (t.sp === 'cypress') yield* cypress(out, x, t.d, tt, mir);
  else if (t.sp === 'oak') yield* liveOak(out, x, t.d, tt, mir);
  else yield* tupelo(out, x, t.d, { ...tt, moss: t.moss * 0.5 }, mir);
}
// The dreamlike level (ctx.dials, all 0 at level 0), on the islands:
//   scale     moss of impossible length: on some trees it trails down into the water like curtains
//   topology  some islands float clear of the water, a ball of earth and hanging roots under them,
//             their moss streaming down below (and their image still in the water under them)
function* clumps(ctx, out, W, dLo, dHi) {
  const dz = ctx.dials || {}, sc = dz.scale || 0, tp0 = dz.topology || 0;
  for (let s = 0; s < CLUMPS.length; s++) {
    for (const { i } of cellsAround(ctx, CLUMPS[s].cell, 60)) {
      const cl = clumpOf(W, s, i);
      if (!cl) continue;
      const hf = hashInts(W.ws, 71, s, i) / 4294967296;
      const lift = tp0 > 0 && cl.type === 'island' && hf < 0.45 * tp0 ? 10 + 22 * ((hf * 7.3) % 1) : 0;
      if (lift && cl.d >= dLo && cl.d < dHi) floatBase(pen(out, STILL, true), cl, ctx.x0, LV + lift, hashInts(W.ws, 72, s, i));
      for (const t0 of cl.trees) {
        if (t0.d < dLo || t0.d >= dHi) continue;
        if (t0.wx < ctx.x0 - 30 || t0.wx > ctx.x0 + ctx.length + 30) continue;
        // (room for a moss set piece to stand alone, and for a boardwalk to pass between trees)
        if (t0.d < 400 && (mossClear(W, t0.wx, t0.d) || walkNear(W, t0.wx, t0.d, 5))) continue;
        const long = sc > 0 && ((t0.seed >>> 3) % 100) / 100 < 0.6 * sc;
        const t = lift || long ? { ...t0, y: LV + lift, mossLen: long ? 1 + 2.6 * sc : lift ? 1.6 : 1 } : t0;
        if (t.d > 400) {
          const tp = pen(out, grove(t.g), true), mp = pen(out, SWAY, true);
          cheapTree(tp, mp, t.wx - ctx.x0, t.d, LV + lift, t.H, t.sp === 'cypress' ? 0 : 1, makeRng(t.seed), t.moss, t.rust);
          if (out.due()) yield;
        } else yield* drawTree(ctx, out, W, t);
      }
    }
  }
}
// The underside of a floating island: lumps of dark earth, roots hanging from it.
function floatBase(o, cl, x0, y, seed) {
  const rng = makeRng(seed), n = 18 + Math.floor(cl.rx);
  for (let k = 0; k < n; k++) {
    const a = rng() * 6.28, rr = Math.sqrt(rng()), dx = Math.cos(a) * cl.rx * rr, dd = Math.sin(a) * cl.rd * rr;
    const depth = (1 - rr) * (3 + cl.rx * 0.25) + 0.6, c = mix3([0.12, 0.09, 0.06], [0.24, 0.2, 0.14], rng());
    put(o, cl.wx - x0 + dx, y - depth * 0.5, -(cl.d + dd), 1.6 + 1.2 * rng(), depth * 0.55, 1.4 + rng(), c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.SURREAL);
    if (rng() < 0.6) bar(o, [cl.wx - x0 + dx, y - depth, -(cl.d + dd)], [cl.wx - x0 + dx + (rng() - 0.5) * 2, y - depth - 2 - 4 * rng(), -(cl.d + dd)], 0.08, [0.2, 0.16, 0.12], 3, KIND.SURREAL);
  }
}

// ---------------------------------------------------------------------------------------------
// MOSS SET PIECES: one to a MOSSCELL-metre cell of the wet country, about one cell in two, a tree
// standing alone in open water 45 to 120 m out, draped far more heavily than anything round it, for
// the eye to rest on as it passes:
//   oak      a great live oak on a hummock of mud and shade, its curtains in front of the deep dark
//            under its crown
//   cypress  a great old bald cypress, its beards half as long again and wider
//   snag     a dead cypress, bleached grey, nothing on its bare limbs but moss; two or three living
//            cypress stand dark 30 to 50 m behind it, so its curtains have dark at their back
// The islands and the near clumps keep clear of it (mossClear), so it stands alone on the water.
// And LEANERS (LEANCELL): a dead tree leaning out of the water 32 to 80 m out, now and then, tufts
// and beards of moss hanging from the underside of its trunk.
// ---------------------------------------------------------------------------------------------
const MOSSCELL = 480, LEANCELL = 170;
const XM = { shore: 0, w: [0, 0, 0, 0], t: 0 };
function mossTreeOf(W, i) {
  return cache(W, 100, i, () => {
    const r = makeRng(hashInts(W.ws, 701, i));
    const wx = (i + 0.2 + 0.6 * r()) * MOSSCELL, u0 = r(), u = r(), dr = r();
    const x = xAt(W, wx, XM);
    const wet = x.w[SECT.SWAMP] + x.w[SECT.BAYOU] + 0.6 * x.w[SECT.RIVER];
    if (u0 > 0.6 * wet) return null;
    const dMax = Math.min(120, x.shore - 30);
    if (dMax < 55) return null;
    const d = 45 + dr * (dMax - 45);
    if (walkNear(W, wx, d, 20)) return null;
    const type = u < 0.45 ? 'oak' : u < 0.7 ? 'cypress' : 'snag';
    const seed = hashInts(W.ws, 702, i), g = hashInts(W.ws, 703, i) & 1;
    const trees = [];
    if (type === 'oak') trees.push({ wx, d, sp: 'oak', H: 16 + 4 * r(), W: 15 + 4 * r(), y: LV + 0.5, ht: 5.2, seed, moss: 1, mossLen: 1.3, mk: 1.15, g: 1 + 2 * g, isle: true });
    else if (type === 'cypress') trees.push({ wx, d, sp: 'cypress', H: 28 + 6 * r(), seed, moss: 1, mossLen: 1.45, mk: 1.2, g: 2 * g });
    else {
      trees.push({ wx, d, sp: 'cypress', dead: true, H: 15 + 6 * r(), seed, moss: 1, mossLen: 1.45, mk: 1.15, g: 2 * g });
      const nb = 2 + Math.floor(r() * 2);
      for (let k = 0; k < nb; k++) trees.push({ wx: wx + (k - (nb - 1) / 2) * (9 + 4 * r()), d: d + 30 + 20 * r(), sp: 'cypress', H: 22 + 6 * r(), seed: hashInts(W.ws, 704, i, k), moss: 0.7, g: 2 * (1 - g) });
    }
    return { wx, d, type, trees };
  });
}
// Whether a set piece stands near (wx, d): the clumps leave it 30 m of open water either side.
function mossClear(W, wx, d) {
  const i = Math.floor(wx / MOSSCELL);
  for (let k = i - 1; k <= i + 1; k++) { const m = mossTreeOf(W, k); if (m && Math.abs(m.wx - wx) < 30 && d > m.d - 25 && d < m.d + 60) return true; }
  return false;
}
function* mossTrees(ctx, out, W, dLo, dHi) {
  for (const { i } of cellsAround(ctx, MOSSCELL, 60)) {
    const m = mossTreeOf(W, i);
    if (!m || m.wx < ctx.x0 - 60 || m.wx > ctx.x0 + ctx.length + 60) continue;
    for (const t of m.trees) {
      if (t.d < dLo || t.d >= dHi) continue;
      if (t.isle) hummock(pen(out, STILL, true), t.wx - ctx.x0, t.d, t.W * 0.75, t.seed);
      yield* drawTree(ctx, out, W, t, true);
    }
  }
}
// A low island of mud and grass under a live oak, its edge wet and dark.
function hummock(o, x, d, R, seed) {
  const rng = makeRng(seed + 17);
  for (let k = 0; k < 30; k++) {
    const a = rng() * 6.28, rr = Math.sqrt(rng()), gx = x + Math.cos(a) * R * rr, gd = d - Math.sin(a) * R * 0.7 * rr;
    const c = rr > 0.8 ? C.mud : mix3(C.floor, [0.14, 0.17, 0.08], rng()), s = 1.2 + 1.4 * rng();
    put(o, gx, LV + 0.25 + 0.25 * (1 - rr), -gd, s * 1.3, 0.2, s, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.GROUND);
  }
}
function leanOf(W, i) {
  return cache(W, 101, i, () => {
    const r = makeRng(hashInts(W.ws, 711, i));
    const wx = (i + 0.15 + 0.7 * r()) * LEANCELL, u0 = r(), dr = r();
    const x = xAt(W, wx, XM);
    if (u0 > 0.32 * (x.w[SECT.SWAMP] + x.w[SECT.BAYOU])) return null;
    const d = 32 + dr * 48;
    if (d > x.shore - 15 || walkNear(W, wx, d, 12) || mossClear(W, wx, d)) return null;
    return { wx, d, a: r() * 6.28, tilt: 0.45 + 0.35 * r(), L: 7 + 6 * r(), seed: hashInts(W.ws, 712, i) };
  });
}
// A dead tree leaning out of the water: a bleached trunk tapering up at a slant, a broken stub or
// two, and moss hanging from the underside of the trunk, short near the foot and longer up it.
function* leaners(ctx, out, W, dLo, dHi) {
  for (const { i } of cellsAround(ctx, LEANCELL, 20)) {
    const t = leanOf(W, i);
    if (!t || t.d < dLo || t.d >= dHi || t.wx < ctx.x0 - 20 || t.wx > ctx.x0 + ctx.length + 20) continue;
    const rng = makeRng(t.seed), x = t.wx - ctx.x0, px = PXM / t.d;
    const o = pen(out, STILL, true), mp = mossPen(out, t.seed, true);
    const st = Math.sin(t.tilt), ux = Math.cos(t.a) * st, uy = Math.cos(t.tilt), ud = Math.sin(t.a) * st * 0.6;
    const ul = Math.hypot(ux, uy, ud), vx = ux / ul, vy = uy / ul, vd = ud / ul;
    const n = 5, r0 = 0.24, r1 = 0.1;
    for (let k = 0; k < n; k++) {
      const f0 = k / n, f1 = (k + 1) / n;
      limbSeg(o, x + vx * t.L * f0, LV - 0.3 + vy * t.L * f0, t.d + vd * t.L * f0, x + vx * t.L * f1, LV - 0.3 + vy * t.L * f1, t.d + vd * t.L * f1,
        Math.max(r0 + (r1 - r0) * (k + 0.5) / n, 0.7 / px), mix3(C.snag, C.barkDk, 0.15 + 0.3 * (k === 0 ? 1 : 0)), px);
    }
    // stubs of broken limbs
    for (let k = 0; k < 2; k++) {
      const f = 0.45 + 0.35 * rng(), bx = x + vx * t.L * f, by = LV - 0.3 + vy * t.L * f, bd = t.d + vd * t.L * f, a = rng() * 6.28;
      limbSeg(o, bx, by, bd, bx + Math.cos(a) * 1.4, by + 0.6 + 0.6 * rng(), bd + Math.sin(a) * 0.8, Math.max(0.07, 0.6 / px), C.snag, px);
    }
    // the moss, from the trunk's underside (above the water by more than its length)
    for (let f = 0.25 + 0.1 * rng(); f < 0.98; f += 0.08 + 0.06 * rng()) {
      const r1x = rng(), by = LV - 0.3 + vy * t.L * f - r0 * 0.7;
      const Lf = Math.min(by - LV - 0.3, (0.6 + 2.6 * Math.pow(r1x, 1.3)) * 1.3 * (0.5 + f));
      festoon(mp, x + vx * t.L * f, by, -(t.d + vd * t.L * f), Lf, px, rng);
      if (out.due()) yield;
    }
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// BOARDWALKS. On some stretches of the wet country (a WALKCELL-metre cell holds one when its whole
// stretch, and 40 m either side, is swamp or bayou water: a few hundred metres in every one to
// three kilometres), a plank walk on posts winds through the cypress water 34 to 112 m out, mostly
// along the line, bending gently toward it and away (walkD, a pure function of world x, so it runs
// on across chunk borders), so a passenger has it in view for many seconds:
//   the deck     weathered grey-brown boards laid ACROSS the walk, one splat a board, their ends
//                standing a little proud of the stringer under them; the dark of the gaps between;
//                now a rotten board, a missing one, a run patched with new yellow wood; a span that
//                sags between its posts
//   the frame    pairs of posts (bents) every 2.4 m standing in the water, dark and wet at the foot,
//                a cap beam across them, diagonal braces between the near posts every other span;
//                a handrail on posts along the far side (on both sides of some walks), mossy here
//                and there; a broken rail now and then
//   along it     landings (a square platform with a bench, an angler with his pole now and then, a
//                lantern at its corner), a pirogue moored at the first, steps down into the water at
//                the walk's start, and at its end a spur out to a fishing shack on the platform at
//                its end; a heron or an egret standing on the rail; lanterns on posts every 19.2 m
//                along the far rail, which by night are lamps that chase at the music's tempo and
//                light pools on the boards
// Everything but the boards themselves goes through the mirroring pen, so the walk stands over its
// own reflection (the boards are flat and seen at a graze: their image would only thicken the line
// of the stringer's). The wood is rigid (MOVE.STILL); people and birds FLASH; the lamps CHASE.
// ---------------------------------------------------------------------------------------------
const WALKCELL = 1300, BENT = 2.4, WW = 1.9, RAILH = 1.05, DECK = LV + 1.05;
const WOOD = [0.46, 0.42, 0.36], WOOD2 = [0.36, 0.33, 0.28], WOOD_ROT = [0.22, 0.19, 0.15], WOOD_NEW = [0.58, 0.48, 0.33];
const POST = [0.3, 0.27, 0.22], POSTWET = [0.1, 0.085, 0.065], STRINGER = [0.2, 0.17, 0.13];
const XW = { shore: 0, w: [0, 0, 0, 0], t: 0 };
const smax = (a, b, k) => (a + b + Math.sqrt((a - b) * (a - b) + k * k)) / 2, smin = (a, b, k) => (a + b - Math.sqrt((a - b) * (a - b) + k * k)) / 2;
function walkOf(W, i) {
  return cache(W, 110, i, () => {
    const r = makeRng(hashInts(W.ws, 801, i));
    const len = 240 + 280 * r(), a = (i + 0.05) * WALKCELL + r() * (WALKCELL * 0.9 - len), b = a + len;
    const L1 = 170 + 120 * r(), L2 = 60 + 40 * r();
    const w = { a, b, d0: 46 + 30 * r(), A1: (0.04 + 0.03 * r()) * L1, L1, p1: r() * 6.28, A2: (0.02 + 0.02 * r()) * L2, L2, p2: r() * 6.28,
      both: r() < 0.4, mid: r() < 0.5, seed: hashInts(W.ws, 802, i) };
    if (r() > 0.85) return null;
    for (let wx = a - 40; wx <= b + 40; wx += 20) {
      xAt(W, wx, XW);
      if (XW.w[SECT.SWAMP] + XW.w[SECT.BAYOU] < 0.85 || XW.shore < 80) return null;
    }
    // what stands along it (all from the walk's own rng, in world x)
    const fr = makeRng(w.seed);
    w.lands = [];
    const nl = 1 + Math.floor(len / 200);
    for (let k = 0; k < nl; k++) {
      const lx = a + len * (k + 0.35 + 0.3 * fr()) / (nl + 0.4);
      w.lands.push({ wx: lx, side: fr() < 0.7 ? 1 : -1, angler: fr() < 0.55, seed: hashInts(w.seed, 11, k) });
    }
    w.birds = [];
    const nb = 1 + Math.floor(fr() * 2.5);
    for (let k = 0; k < nb; k++) w.birds.push({ wx: a + 20 + (len - 40) * fr(), type: fr() < 0.5 ? 'heron' : 'egret', seed: hashInts(w.seed, 12, k) });
    w.shackSeed = hashInts(w.seed, 13);
    w.spur = 12 + 6 * fr();
    return w;
  });
}
// The walk's distance at world x: a long gentle swing and a shorter one, kept between 34 m and
// 22 m short of the shore with soft limits (no corner where it meets one).
function walkD(W, w, wx) {
  const u = wx - w.a;
  const d = w.d0 + w.A1 * Math.sin(u * 6.2832 / w.L1 + w.p1) + w.A2 * Math.sin(u * 6.2832 / w.L2 + w.p2);
  return smin(smax(d, 36, 6), Math.min(112, shoreAt(W, wx) - 22), 6);
}
function walkAt(W, wx) {
  const i = Math.floor(wx / WALKCELL);
  for (let k = i - 1; k <= i + 1; k++) { const w = walkOf(W, k); if (w && wx > w.a - 30 && wx < w.b + 30) return w; }
  return null;
}
// Whether (wx, d) is within m metres of a walk (its spur and shack included).
function walkNear(W, wx, d, m) {
  const w = walkAt(W, wx);
  if (!w) return false;
  if (wx > w.a - m && wx < w.b + m && Math.abs(d - walkD(W, w, clamp(wx, w.a, w.b))) < m) return true;
  const db = walkD(W, w, w.b), ds = spurEnd(W, w);
  return Math.abs(wx - w.b) < 8 + m && d > Math.min(db, ds) - 5 - m && d < Math.max(db, ds) + 5 + m;
}
// The spur at the walk's end runs out away from the line, or toward it if the shore is too near.
function spurEnd(W, w) {
  const db = walkD(W, w, w.b);
  return db + w.spur + 12 < shoreAt(W, w.b) - 6 ? db + w.spur : Math.max(32, db - w.spur);
}
// A run of boards from a to b (chunk-local x and distance, deck height y), wid wide, boards about
// pitch apart along it, laid across it; sag lowers its middle. salt and the walk's seed pick each
// board's wood. glow(wx) > 0 lights the boards near a lantern at night (warm, painted by hand).
function boards(pl, ax, ad, ay, bx, bd, by, wid, pitch, seed, salt, sag, missK, glow, x0) {
  const dx = bx - ax, dd = bd - ad, len = Math.hypot(dx, dd) || 1e-6, tx = dx / len, td = dd / len;
  const q = quatXTo(-td, 0, -tx);
  const n = Math.max(1, Math.round(len / pitch)), p = len / n;
  const patched = (hashInts(seed, salt, 99) & 15) === 0;
  for (let j = 0; j < n; j++) {
    const t = (j + 0.5) / n, h = hashInts(seed, salt, j) / 4294967296;
    if (h < missK) continue;                                   // a board missing: the dark water under it
    const h2 = (h * 7.13) % 1;
    let c = h < missK + 0.06 ? WOOD_ROT : patched || h > 0.96 ? mix3(WOOD_NEW, WOOD, 0.3 * h2) : mix3(WOOD2, WOOD, h2);
    const x = ax + dx * t, gl = glow ? glow(x0 + x) : 0;
    if (gl > 0) c = [c[0] * (1 + 1.6 * gl), c[1] * (1 + 1.25 * gl), c[2] * (1 + 0.6 * gl)];
    put(pl, x + (h2 - 0.5) * 0.04, ay + (by - ay) * t - sag * Math.sin(Math.PI * t), -(ad + dd * t), wid / 2 + 0.1 + 0.06 * h2, 0.035, p * 0.3, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], KIND.BUILDING);
  }
}
// A post from the water up to y: wet and dark at the foot.
function post(o, x, d, y, r, lean = 0) {
  bar(o, [x, LV - 0.4, -d], [x + lean * 0.3, LV + 0.35, -d], r * 1.08, POSTWET, 1);
  bar(o, [x + lean * 0.3, LV + 0.35, -d], [x + lean, y, -d], r, POST, Math.max(1, Math.round((y - LV) / 1.4)));
}
function* boardwalks(ctx, out, W, night) {
  for (const { i } of cellsAround(ctx, WALKCELL, 40)) {
    const w = walkOf(W, i);
    if (!w || w.b + 40 < ctx.x0 || w.a - 40 > ctx.x0 + ctx.length) continue;
    yield* drawWalk(ctx, out, W, w, night);
  }
}
function* drawWalk(ctx, out, W, w, night) {
  const x0 = ctx.x0, L = ctx.length, ws = W.ws;
  const o = pen(out, STILL, true), pl = pen(out, STILL, false), f = pen(out, FLASH, true);
  const dk = dkOf(out);
  const dAt = (wx) => walkD(W, w, wx);
  // lanterns every 8th bent along the far rail (some gone); by night they light the boards round them
  const lantern = (k) => (k & 7) === 0 && (hashInts(w.seed, 21, k) & 3) !== 0;
  const glow = night ? (wx) => { const k = Math.round(wx / (8 * BENT)) * 8; return lantern(k) ? Math.max(0, 1 - Math.abs(wx - k * BENT) / 4.5) : 0; } : null;
  const landOn = (wx, side) => w.lands.some((l) => l.side === side && Math.abs(l.wx - wx) < 2.6);
  const kA = Math.ceil(w.a / BENT), kB = Math.floor(w.b / BENT);
  const k0 = Math.max(kA, Math.floor((x0 - 6) / BENT)), k1 = Math.min(kB, Math.ceil((x0 + L + 6) / BENT));
  let prev = null;
  for (let k = k0; k <= k1; k++) {
    const wx = k * BENT, d = dAt(wx), x = wx - x0;
    const sl = (dAt(wx + 1) - dAt(wx - 1)) / 2, tl = Math.hypot(1, sl), tx = 1 / tl, td = sl / tl, nx = -td, nd = tx;
    const hb = hashInts(ws, 811, k) / 4294967296;
    const y = DECK + 0.05 * noise1(wx / 37, w.seed);
    const rp = Math.max(0.075, 0.0009 * d), rr = Math.max(0.045, 0.0007 * d);
    const cur = { k, wx, x, d, y, nx, nd };
    // the bent: two posts, a cap beam across under the deck
    for (const sg of [-1, 1]) post(o, x + nx * sg * WW * 0.42, d + nd * sg * WW * 0.42, y - 0.1, rp, (hb - 0.5) * 0.25);
    bar(o, [x - nx * WW * 0.55, y - 0.2, -(d - nd * WW * 0.55)], [x + nx * WW * 0.55, y - 0.2, -(d + nd * WW * 0.55)], rp * 0.8, STRINGER, 2);
    // handrail posts: the far side always, the near side on some walks
    for (const sg of w.both ? [-1, 1] : [1]) {
      if (landOn(wx, sg)) continue;
      const px0 = x + nx * sg * WW * 0.48, pd0 = d + nd * sg * WW * 0.48, top = lantern(k) && sg === 1 ? y + 2.1 : y + RAILH + 0.05;
      bar(o, [px0, y - 0.15, -pd0], [px0, top, -pd0], rr * 1.1, POST, 2);
      if (top > y + 2) {
        // a lantern on its post: a dark cap and frame, amber glass by day, a lamp by night that chases
        put(o, px0, top + 0.05, -pd0, 0.17, 0.05, 0.17, 0.1, 0.09, 0.08, 1, 0, 0, 0, 1, KIND.BUILDING);
        if (night) lampAt(o, px0, top - 0.17, -pd0, 0.15, [1, 0.72, 0.36], CHASE);
        else put(o, px0, top - 0.17, -pd0, 0.1, 0.13, 0.1, 0.5, 0.4, 0.24, 1, 0, 0, 0, 1, KIND.BUILDING);
      }
    }
    if (prev && prev.k === k - 1) {
      const a = prev, hs = hashInts(ws, 812, k) / 4294967296;
      const sag = hs < 0.12 ? 0.06 + 1.2 * hs : 0, missK = hs > 0.95 ? 0.18 : 0.025;
      const pitch = Math.max(0.17, 0.0028 * (a.d + d) / 2) * dk;
      boards(pl, a.x, a.d, a.y + 0.02, x, d, y + 0.02, WW, pitch, w.seed, k, sag, missK, glow, x0);
      // the stringers under the board ends (sagging with the span), the near side's braces
      const mx = (a.x + x) / 2, md = (a.d + d) / 2, my = (a.y + y) / 2 - sag;
      const mnx = (a.nx + nx) / 2, mnd = (a.nd + nd) / 2, rs = Math.max(0.065, 0.0008 * d);
      for (const sg of [-1, 1]) {
        const e = sg * WW * 0.47;
        bar(o, [a.x + a.nx * e, a.y - 0.1, -(a.d + a.nd * e)], [mx + mnx * e, my - 0.1, -(md + mnd * e)], rs, STRINGER, 1);
        bar(o, [mx + mnx * e, my - 0.1, -(md + mnd * e)], [x + nx * e, y - 0.1, -(d + nd * e)], rs, STRINGER, 1);
      }
      if (k & 1) {
        const e = -WW * 0.42;
        bar(o, [a.x + a.nx * e, LV + 0.15, -(a.d + a.nd * e)], [x + nx * e, y - 0.25, -(d + nd * e)], rp * 0.6, POST, 2);
      }
      // the handrail: a top rail (gone on a broken span), a middle rail on some walks; moss on it
      for (const sg of w.both ? [-1, 1] : [1]) {
        if (landOn((a.wx + wx) / 2, sg) || landOn(a.wx, sg) || landOn(wx, sg)) continue;
        const e = sg * WW * 0.48, hr = hashInts(ws, 813, k, sg) / 4294967296;
        const A = [a.x + a.nx * e, a.y + RAILH, -(a.d + a.nd * e)], B = [x + nx * e, y + RAILH, -(d + nd * e)];
        if (hr > 0.04) bar(o, A, B, rr, WOOD2, 2);
        else bar(o, A, [B[0], B[1] - 0.7, B[2]], rr, WOOD2, 2);        // broken: hanging from one post
        if (w.mid) bar(o, [A[0], A[1] - 0.5, A[2]], [B[0], B[1] - 0.5, B[2]], rr * 0.85, WOOD2, 2);
        if (hr > 0.95) {
          const mp = mossPen(out, w.seed + k, true);
          festoon(mp, (A[0] + B[0]) / 2 + (hr - 0.92) * 8, A[1] - rr, (A[2] + B[2]) / 2, 0.8 + 12 * (hr - 0.95), PXM / d, makeRng(hashInts(w.seed, 31, k)));
        }
      }
    }
    prev = cur;
    if (out.due()) yield;
  }
  const inChunk = (wx, m = 12) => wx > x0 - m && wx < x0 + L + m;
  // the start: steps down into the water, and the pirogue moored by them
  if (inChunk(w.a)) {
    const wx = kA * BENT, d = dAt(wx), x = wx - x0, y = DECK;
    for (let s = 1; s <= 3; s++) boards(pl, x - s * 0.45 - 0.2, d - 0.6, y - s * 0.3, x - s * 0.45 + 0.2, d - 0.6, y - s * 0.3, 1.2, 0.2, w.seed, 900 + s, 0, 0, null, x0);
    post(o, x - 1.6, d - 0.6, y - 0.95, 0.08);
    const rng = makeRng(hashInts(w.seed, 41));
    boat(o, f, x - 4.5, d - 2.6, 0.12, rng, 'pirogue', false);
  }
  // landings
  for (const l of w.lands) {
    if (!inChunk(l.wx)) continue;
    const rng = makeRng(l.seed), x = l.wx - x0, dw = dAt(l.wx), PS = 4.2, side = l.side;
    const dc = dw + side * (WW / 2 + PS / 2 - 0.1), y = DECK + 0.02;
    const pitch = Math.max(0.17, 0.0028 * dc) * dk;
    for (const rr of [-1, 1]) boards(pl, x - PS / 2, dc + rr * PS / 4, y, x + PS / 2, dc + rr * PS / 4, y, PS / 2 + 0.05, pitch, l.seed, 700 + rr, 0, 0.02, glow, x0);
    const rp = Math.max(0.075, 0.0009 * dc), rr2 = Math.max(0.045, 0.0007 * dc);
    for (const ex of [-1, 0, 1]) for (const ed of [-1, 1]) post(o, x + ex * PS * 0.46, dc + ed * PS * 0.46, y - 0.1, rp);
    // rails on its three open sides
    const outer = dc + side * PS * 0.48, inner = dc - side * PS * 0.48;
    for (const ex of [-1, 1]) {
      bar(o, [x + ex * PS * 0.48, y - 0.1, -inner], [x + ex * PS * 0.48, y + RAILH, -inner], rr2, POST, 2);
      bar(o, [x + ex * PS * 0.48, y - 0.1, -outer], [x + ex * PS * 0.48, y + RAILH, -outer], rr2, POST, 2);
      bar(o, [x + ex * PS * 0.48, y + RAILH, -inner], [x + ex * PS * 0.48, y + RAILH, -outer], rr2, WOOD2, 2);
    }
    bar(o, [x - PS * 0.48, y + RAILH, -outer], [x + PS * 0.48, y + RAILH, -outer], rr2, WOOD2, 3);
    for (const sg of [-1, 1]) bar(o, [x - PS * 0.48, y - 0.1, -(dc + sg * PS * 0.47)], [x + PS * 0.48, y - 0.1, -(dc + sg * PS * 0.47)], rp * 0.9, STRINGER, 3);
    // a bench along the outer rail, facing the walk (seat, back, legs: drawn 1.4 times life size,
    // as the angler is drawn 1.8 times)
    const bd = outer - side * 0.55, K = 1.4;
    put(o, x, y + 0.45 * K, -bd, 0.75 * K, 0.035 * K, 0.17 * K, WOOD[0], WOOD[1], WOOD[2], 1, 0, 0, 0, 1, KIND.BUILDING);
    put(o, x, y + 0.75 * K, -(bd + side * 0.2 * K), 0.75 * K, 0.1 * K, 0.03 * K, WOOD2[0], WOOD2[1], WOOD2[2], 1, 0, 0, 0, 1, KIND.BUILDING);
    for (const ex of [-0.65, 0.65]) bar(o, [x + ex * K, y, -bd], [x + ex * K, y + 0.44 * K, -bd], 0.04 * K, STRINGER, 1);
    // a lantern on the outer corner post
    const lx = x + PS * 0.48, ly = y + 2.1;
    bar(o, [lx, y + RAILH, -outer], [lx, ly, -outer], rr2, POST, 1);
    put(o, lx, ly + 0.05, -outer, 0.17, 0.05, 0.17, 0.1, 0.09, 0.08, 1, 0, 0, 0, 1, KIND.BUILDING);
    if (night) lampAt(o, lx, ly - 0.17, -outer, 0.15, [1, 0.72, 0.36], CHASE);
    else put(o, lx, ly - 0.17, -outer, 0.1, 0.13, 0.1, 0.5, 0.4, 0.24, 1, 0, 0, 0, 1, KIND.BUILDING);
    // the angler: on the near edge of the landing if it is on the near side, or on the walk's near
    // edge across from it, sitting with his legs over the water, his pole out toward the line and a
    // line down from its tip
    if (l.angler) {
      const ad = side < 0 ? dc - PS * 0.42 : dw - WW * 0.45, ax = x - 0.8;
      person(f, ax, y - 0.15, ad, rng, 'sit', 1.8);
      const tipX = ax + 2.2, tipY = y + 2.6, tipD = ad - 3.2;
      bar(f, [ax + 0.2, y + 1.0, -ad], [tipX, tipY, -tipD], 0.035, [0.32, 0.27, 0.2], 4, KIND.OTHER, FLASH);
      // (the line: faint, or it reads as a white stick)
      for (let j = 0; j < 3; j++) { const t = (j + 0.5) / 3; put(f, tipX + 0.1 * t, tipY + (LV - tipY) * t, -tipD, 0.012, (tipY - LV) / 3 * 0.55, 0.012, 0.42, 0.42, 0.4, 0.35, 0, 0, 0, 1, KIND.OTHER, FLASH); }
      put(f, tipX + 0.1, LV + 0.08, -tipD, 0.07, 0.07, 0.07, 0.8, 0.25, 0.12, 1, 0, 0, 0, 1, KIND.OTHER, FLASH);   // a red float
    }
    if (out.due()) yield;
  }
  // a heron or an egret standing on the far rail
  for (const bd of w.birds) {
    if (!inChunk(bd.wx, 4)) continue;
    const k = Math.round(bd.wx / BENT), wx = k * BENT;
    if (landOn(wx, 1) || wx < w.a || wx > w.b) continue;
    const d = dAt(wx), sl = (dAt(wx + 1) - dAt(wx - 1)) / 2, tl = Math.hypot(1, sl);
    wader(f, wx - x0 - (sl / tl) * WW * 0.48, DECK + RAILH + 0.06, d + (1 / tl) * WW * 0.48, bd.type, makeRng(bd.seed), 2);
  }
  // the end: a spur out to a fishing shack on a platform
  if (inChunk(w.b, 20)) yield* walkShack(ctx, out, W, w, night, glow);
}
function* walkShack(ctx, out, W, w, night, glow) {
  const x0 = ctx.x0, o = pen(out, STILL, true), pl = pen(out, STILL, false), f = pen(out, FLASH, true);
  const rng = makeRng(w.shackSeed), dk = dkOf(out);
  const wx = Math.floor(w.b / BENT) * BENT, x = wx - x0, db = walkD(W, w, wx), de = spurEnd(W, w), dir = de > db ? 1 : -1;
  const y = DECK + 0.02;
  // the spur: boards across it (along the line), posts in pairs
  const d1 = db + dir * WW * 0.5, d2 = de - dir * 2.6;
  boards(pl, x, d1, y, x, d2, y, 1.6, Math.max(0.17, 0.0028 * de) * dk, w.seed, 600, 0, 0.04, null, x0);
  for (let s = d1 + dir * 1.2; dir > 0 ? s < d2 : s > d2; s += dir * 2.4) for (const sg of [-1, 1]) post(o, x + sg * 0.7, s, y - 0.1, Math.max(0.075, 0.0009 * s));
  // the platform and the shack on it, its door to the spur
  const PS = 5.6, dc = de + dir * 0.2;
  for (const rr of [-1, 1]) boards(pl, x - PS / 2, dc + rr * PS / 4, y, x + PS / 2, dc + rr * PS / 4, y, PS / 2 + 0.05, Math.max(0.17, 0.0028 * dc) * dk, w.seed, 610 + rr, 0, 0.02, null, x0);
  for (const ex of [-1, 1]) for (const ed of [-1, 1]) post(o, x + ex * PS * 0.46, dc + ed * PS * 0.46, y - 0.1, Math.max(0.09, 0.001 * dc));
  const s0 = Math.max(0.14, 0.0055 * dc) * dk, wall = PLANK[Math.floor(rng() * 3)], rusty = rng() < 0.6;
  // (its front, with the door, faces the line when the spur comes from the line's side)
  yield* box(o, x + 0.3, y, dc + dir * 0.6, 4.2, 3.6, 2.3, dir > 0 ? 0 : Math.PI, wall, rusty ? RUST : TIN, {
    s: s0, rh: 0.9, night, salt: w.shackSeed, rng,
    win: (a, b, face, len) => (face === 0 && Math.abs(a - 0.45) * len < 0.45 && b < 0.85 ? 2 : (face === 0 || face === 1) && Math.abs(a - 0.8) * len < 0.4 && b > 0.4 && b < 0.75 ? 1 : 0),
    roofFn: (a, b, tone) => { const c = rusty ? mix3(TIN, RUST, 0.4 + 0.5 * noise1(a * 9, w.shackSeed)) : TIN; return mul3(c, tone * ((Math.floor(a * 15) & 1) ? 0.85 : 1)); },
  });
  put(o, x + 1.6, y + 3.4, -(dc + dir * 0.9), 0.08, 0.5, 0.08, 0.14, 0.13, 0.13, 1, 0, 0, 0, 1, KIND.BUILDING);   // the stovepipe
  if (night) lampAt(o, x - 1.4, y + 2.1, -(dc - dir * 1.4), 0.1, LAMP);
  // a pirogue tied up beside the platform; crawfish traps stacked on it
  boat(o, f, x + 0.5, dc + dir * (PS / 2 + 1.3), 0.06, rng, 'pirogue', false);
  for (let k = 0; k < 3; k++) put(o, x - PS * 0.35 + k * 0.5, y + 0.25, -(dc - dir * PS * 0.32), 0.24, 0.22, 0.24, 0.32, 0.3, 0.26, 1, 0, 0, 0, 1, KIND.OTHER);
}

// ---------------------------------------------------------------------------------------------
// THE SWAMP FOREST'S EDGE. Wherever the shore is forest (not the higher ground), its front rank
// stands at the water, one tree to a FCELL-metre cell of the line: within 330 m drawn whole (moss
// and all), further out as cheapTree(); behind it three ragged back rows of cheap crowns, an
// emergent old cypress standing over them now and then (the ragged flat-topped skyline); under the
// crowns the dark of the forest's depths, from the water up, with a pale trunk here and there.
// Everything is mirrored: the reflection starts at the trees' feet.
// ---------------------------------------------------------------------------------------------
const FCELL = 12;
const XE = { shore: 0, w: [0, 0, 0, 0], t: 0 };
function edgeTree(W, i, row) {
  return cache(W, 20 + row, i, () => {
    const cell = row === 0 ? FCELL : 8 + 2 * row;
    const r = makeRng(hashInts(W.ws, 91 + row, i));
    const wx = (i + 0.15 + 0.7 * r()) * cell;
    const x = xAt(W, wx, XE);
    if (x.w[SECT.HIGH] > 0.45) return null;
    if (row === 0 && r() < 0.1) return null;     // (a gap now and then: the dark behind)
    if (row < 2 && nearSite(W, wx)) return null;
    const d = x.shore + (row === 0 ? 1.5 + 6 * r() : 4 + 13 * row + 8 * r());
    const u = r();
    const sp = u < 0.58 ? 'cypress' : 'tupelo';
    const emergent = sp === 'cypress' && r() < 0.12;
    const H = sp === 'cypress' ? (emergent ? 27 + 6 * r() : 16 + 9 * r()) : 12 + 7 * r();
    return { wx, d, sp, H, seed: hashInts(W.ws, 93 + row, i), rust: sp === 'cypress' && r() < 0.035, moss: 0.5 + 0.5 * r(),
      g: (sp === 'cypress' ? 0 : 1) + (hashInts(W.ws, 78, i, row) & 1) * 2 };
  });
}
function* forestEdge(ctx, out, W, dLo, dHi) {
  const x0 = ctx.x0, L = ctx.length;
  // the dark under the crowns, from the water up, every few metres of shore
  const o = pen(out, STILL, true);
  for (let wx = x0; wx < x0 + L;) {
    const x = xAt(W, wx, XE), d = x.shore + 9, st = Math.max(2, d * 0.012);
    if (x.w[SECT.HIGH] < 0.45 && d >= dLo && d < dHi) {
      // (as tall as the crowns' undersides, so no sky shows under the back rows)
      // (and lower where a shack or a jetty leaves a gap in the front ranks: only the back rows' crowns
      // stand there, and the dark showed over them as a grey halo)
      const h = (13 + 5 * noise1(wx / 31, W.ws + 41)) * (nearSite(W, wx, 14) ? 0.6 : 1), k = 0.8 + 0.4 * noise1(wx / 7, W.ws + 42);
      put(o, wx - x0, LV + h * 0.3, -d, st * 0.8, h * 0.3, st, 0.03 * k, 0.033 * k, 0.024 * k, 1, 0, 0, 0, 1, KIND.TREE);
      put(o, wx - x0, LV + h * 0.62, -(d + 3), st * 0.8, h * 0.2, st, 0.045 * k, 0.06 * k, 0.035 * k, 1, 0, 0, 0, 1, KIND.TREE);
      if (noise1(wx / 5.3, W.ws + 43) > 0.72) {
        // a pale trunk in the gloom
        put(o, wx - x0, LV + h * 0.3, -(d - 2), Math.max(0.25, d * 0.0012), h * 0.17, 0.25, C.bark[0] * 0.6, C.bark[1] * 0.6, C.bark[2] * 0.6, 1, 0, 0, 0, 1, KIND.TREE);
      }
    }
    wx += st;
    if (out.due()) yield;
  }
  for (let row = 0; row < 4; row++) {
    const cell = row === 0 ? FCELL : 8 + 2 * row;
    for (const { i } of cellsAround(ctx, cell, 40)) {
      const t = edgeTree(W, i, row);
      if (!t || t.d < dLo || t.d >= dHi) continue;
      if (row === 0 && t.d < 330) { yield* drawTree(ctx, out, W, t); continue; }
      if (t.d < 330) { yield* backTree(ctx, out, t); continue; }
      // (a back-row tree no taller than the one in front of it hides behind it: drawn thin)
      const rng = makeRng(t.seed);
      const sp = t.sp === 'cypress' ? 0 : 1;
      const tp = pen(out, grove(t.g), true), mp = pen(out, SWAY, true);
      cheapTree(tp, mp, t.wx - x0, t.d, LV, t.H, sp, rng, row === 0 ? 1 : 0.5, t.rust, row === 0);
      if (out.due()) yield;
    }
  }
}

// A back-row tree near enough to show its texture: only its crown shows over the front rank, so a
// crown of leaf pads (cheapTree's lumps, filled), a few festoons of moss under it.
function* backTree(ctx, out, t) {
  const rng = makeRng(t.seed), x = t.wx - ctx.x0, d = t.d, px = PXM / d;
  const tp = pen(out, grove(t.g), true), mp = pen(out, SWAY, true);
  const cy = t.sp === 'cypress', H = t.H, w = H * (cy ? 0.6 : 0.5), s = clamp(8 / px, 0.3, 3) * dkOf(out);
  const lit = cy ? (t.rust ? C.rustLit : C.cyLit) : C.tuLit, mid = cy ? (t.rust ? C.rustMid : C.cyMid) : C.tuMid, dk = cy ? C.cyDk : C.tuDk;
  for (let k = 0; k < 4; k++) {
    const rx = w * (0.28 + 0.1 * rng()), cxk = x + (k - 1.5) * w * 0.26, cyk = LV + H * (k & 1 ? 0.72 : 0.86) + rng() * 1.5;
    leafPad(tp, cxk, cyk, d + (rng() - 0.5) * 3, rx, rx * (cy ? 0.45 : 0.6), rx * 0.8, s, lit, mid, dk, rng, 40);
    if (rng() < t.moss) festoon(mp, cxk + (rng() - 0.5) * rx, cyk - rx * 0.4, -d, (1.5 + 2.5 * rng()) * 1.4, px, rng);
  }
  if (out.due()) yield;
}

// ---------------------------------------------------------------------------------------------
// THE HIGHER GROUND's live oaks: scattered over the land in world cells, wide and low, each hung
// with moss (drawn whole within 330 m, cheap beyond).
// ---------------------------------------------------------------------------------------------
const OAKCELL = 62;
function oakOf(W, i, j) {
  return cache(W, 30, i * 64 + j, () => {
    const r = makeRng(hashInts(W.ws, 95, i, j));
    const wx = (i + 0.2 + 0.6 * r()) * OAKCELL;
    const x = xAt(W, wx, XE);
    const dd = 40 * Math.pow(1.45, j), d = dd * (1 + 0.4 * r());
    if (x.w[SECT.HIGH] < 0.6 || d < x.shore + 16) return null;
    if (r() > (j < 4 ? 0.6 : 0.5)) return null;
    if (hiBlock(W, wx, d)) return null;
    const Wd = 14 + 5 * r();
    return { wx, d, sp: 'oak', H: 14 + 5 * r(), W: Wd, y: heightAt(W, wx, d), seed: hashInts(W.ws, 96, i, j), moss: 0.75 + 0.25 * r(),
      g: 1 + (hashInts(W.ws, 79, i, j) & 1) * 2 };
  });
}
function* highOaks(ctx, out, W, dLo, dHi) {
  for (const { i } of cellsAround(ctx, OAKCELL, 40)) {
    for (let j = 0; j < 11; j++) {
      const t = oakOf(W, i, j);
      if (!t || t.d < dLo || t.d >= dHi) continue;
      if (t.d < 330) yield* drawTree(ctx, out, W, t, false);
      else {
        const tp = pen(out, grove(t.g), false), mp = pen(out, SWAY, false);
        cheapTree(tp, mp, t.wx - ctx.x0, t.d, t.y, t.H, 2, makeRng(t.seed), 1);
        if (out.due()) yield;
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------
// BUILDING KIT. Faces are tiled with small flat splats lying in the face (panel), each splat set
// on a jittered grid so neighbours overlap; a box has all four walls and both roof slopes, since a
// passing train sees the front, both ends and part of the back. Ends and fronts take clearly
// different tones (the -x end in the sun, the +x end in shade) so the corners read in motion.
// Windows are dark glass by day and, at night, most of them lit (KIND.LIGHT), with their images in
// the water. Rigid things stand still on the beat (a pen with MOVE.STILL) unless a caller groups them.
// ---------------------------------------------------------------------------------------------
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
// A parallelogram from corner o (splat space) along unit U for lu metres and unit V for lv metres,
// tiled with splats about s across; colorAt(a, b) -> [r, g, b] (with .light for a lamp) or null.
function* panel(o, P, U, V, lu, lv, s, colorAt, kind = KIND.BUILDING, thick = 0.12, rng = null) {
  const nu = Math.max(1, Math.round(lu / (s * 1.4))), nv = Math.max(1, Math.round(lv / (s * 1.4)));
  const su = (lu / nu) * 0.66, sv = (lv / nv) * 0.66;
  const q = quatBasis(U[0], U[1], U[2], V[0], V[1], V[2]);
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = (i + 0.5 + (rng ? (rng() - 0.5) * 0.2 : 0)) / nu, b = (j + 0.5) / nv;
      const c = colorAt(a, b);
      if (!c) continue;
      put(o, P[0] + U[0] * a * lu + V[0] * b * lv, P[1] + U[1] * a * lu + V[1] * b * lv, P[2] + U[2] * a * lu + V[2] * b * lv,
        su, sv, Math.max(0.02, s * thick), c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], c.light ? KIND.LIGHT : kind, c.light ? -1 : 0);
      if (o.out.due()) yield;
    }
  }
}
const lit = (c) => { const l = [c[0], c[1], c[2]]; l.light = true; return l; };
const LAMP = [1, 0.74, 0.4], LAMPC = lit(LAMP);
// A frame for a thing at (x, y0, d) turned by yaw: E along its front, F out of its front (toward
// the camera when yaw = 0), and P(lx, ly, lf) a point in it, in splat space.
function frame(x, y0, d, yaw) {
  const E = [Math.cos(yaw), 0, Math.sin(yaw)], F = [-Math.sin(yaw), 0, Math.cos(yaw)];
  return { E, F, Y: [0, 1, 0], P: (lx, ly, lf) => [x + E[0] * lx + F[0] * lf, y0 + ly, -d + E[2] * lx + F[2] * lf] };
}
const neg = (v) => [-v[0], -v[1], -v[2]];
// A box building: w along its front, dep deep, h to the eaves; a gable roof rh high with its ridge
// along the front (or, gableFront, running back from it); opts.win(a, b, face) -> 0 wall, 1 window,
// 2 door; opts.night lights the windows (by a hash of the window). wall, roof: colours.
function* box(o, x, y0, d, w, dep, h, yaw, wall, roof, opts = {}) {
  const s = opts.s || 0.3, rh = opts.rh != null ? opts.rh : 1.4, ov = opts.ov != null ? opts.ov : 0.35;
  const Fm = frame(x, y0, d, yaw), { E, F, Y, P } = Fm;
  const rng = opts.rng || null, night = !!opts.night, salt = opts.salt || 0;
  const glass = [0.07, 0.08, 0.09];
  const wf = (face, tone, len) => (a, b) => {
    const k = opts.win ? opts.win(a, b, face, len) : 0;
    if (k === 1) {
      if (night && ((hashInts(salt, face, Math.floor(a * 9), Math.floor(b * 3)) & 3) !== 0)) return LAMPC;
      return glass;
    }
    if (k === 2) return [0.12, 0.09, 0.07];
    if (k === 3 && opts.trim) return mul3(opts.trim, tone);
    return [wall[0] * tone, wall[1] * tone, wall[2] * tone];
  };
  // front, the sunlit (-x) end, the shaded (+x) end, the back
  yield* panel(o, P(-w / 2, 0, dep / 2), E, Y, w, h, s, wf(0, 0.86, w), KIND.BUILDING, 0.12, rng);
  yield* panel(o, P(-w / 2, 0, -dep / 2), F, Y, dep, h, s, wf(1, 1, dep), KIND.BUILDING, 0.12, rng);
  yield* panel(o, P(w / 2, 0, -dep / 2), F, Y, dep, h, s, wf(2, 0.6, dep), KIND.BUILDING, 0.12, rng);
  yield* panel(o, P(-w / 2, 0, -dep / 2), E, Y, w, h, s, wf(3, 0.7, w), KIND.BUILDING, 0.12, rng);
  if (opts.noRoof) return;
  // the roof: two slopes and the gable triangles
  const along = opts.gableFront ? F : E, across = opts.gableFront ? E : F;
  const L = opts.gableFront ? dep : w, B = opts.gableFront ? w : dep;
  const half = B / 2 + ov, sl = Math.hypot(half, rh);
  const c0 = opts.gableFront ? P(0, h, -dep / 2 - ov) : P(-w / 2 - ov, h, 0);
  for (const sg of [1, -1]) {
    const V = [(-across[0] * sg * half) / sl, rh / sl, (-across[2] * sg * half) / sl];
    const org = [c0[0] + across[0] * sg * half, c0[1], c0[2] + across[2] * sg * half];
    const tone = (sg === 1) === !opts.gableFront ? 0.95 : sg === 1 ? 0.8 : 0.66;
    yield* panel(o, org, along, V, L + 2 * ov, sl, s, (a, b) => {
      if (opts.roofFn) return opts.roofFn(a, b, tone);
      return [roof[0] * tone, roof[1] * tone, roof[2] * tone];
    }, KIND.BUILDING, 0.12, rng);
  }
  if (rh > 0.3) {
    for (const sg of [-1, 1]) {
      const org = opts.gableFront ? P(-w / 2, h, sg * dep / 2) : P(sg * w / 2, h, -dep / 2);
      const tone = opts.gableFront ? (sg > 0 ? 0.86 : 0.7) : (sg < 0 ? 1 : 0.6);
      yield* panel(o, org, across === E ? E : F, Y, B, rh, s, (a, b) => (Math.abs(a - 0.5) * 2 > 1 - b ? null : [wall[0] * tone, wall[1] * tone, wall[2] * tone]), KIND.BUILDING, 0.12, rng);
    }
  }
}
// A thin straight member with a pen (posts, rails, poles), r thick, in n pieces.
function bar(o, a, b, r, c, n = 2, kind = KIND.BUILDING, mv = 0) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz) || 1e-6;
  const q = quatXTo(dx / len, dy / len, dz / len), sl = (len / n) * 0.55;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    put(o, a[0] + dx * t, a[1] + dy * t, a[2] + dz * t, Math.max(sl, r), r, r, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], kind, mv);
  }
}
// A lamp: a bright core and a soft halo (KIND.LIGHT), with its image in the water if the pen mirrors.
function lampAt(o, x, y, z, s, c = LAMP, mv = 0) {
  put(o, x, y, z, s, s, s, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.LIGHT, mv);
  put(o, x, y, z - 0.05, s * 4.5, s * 4.5, s * 1.5, c[0], c[1], c[2], 0.16, 0, 0, 0, 1, KIND.LIGHT, mv);
}

// People, drawn 1.8 times life size so they read from the train, brighten on the beat (FLASH).
const CLOTH = [[0.62, 0.14, 0.1], [0.2, 0.3, 0.5], [0.7, 0.6, 0.2], [0.24, 0.34, 0.22], [0.7, 0.7, 0.66], [0.4, 0.3, 0.22]];
const SKIN = [[0.6, 0.44, 0.34], [0.46, 0.32, 0.22], [0.3, 0.2, 0.14]];
function person(o, x, y0, d, rng, pose = 'stand', k = 1.8) {
  const cl = CLOTH[Math.floor(rng() * CLOTH.length)], tr = rng() < 0.5 ? [0.18, 0.2, 0.26] : [0.36, 0.3, 0.2], sk = SKIN[Math.floor(rng() * 3)];
  const z = -d;
  if (pose === 'sit') {
    put(o, x, y0 + 0.25 * k, z, 0.22 * k, 0.12 * k, 0.16 * k, tr[0], tr[1], tr[2], 1, 0, 0, 0, 1, KIND.OTHER, FLASH);
    put(o, x, y0 + 0.62 * k, z, 0.2 * k, 0.28 * k, 0.14 * k, cl[0], cl[1], cl[2], 1, 0, 0, 0, 1, KIND.OTHER, FLASH);
    put(o, x, y0 + 1.0 * k, z, 0.1 * k, 0.12 * k, 0.1 * k, sk[0], sk[1], sk[2], 1, 0, 0, 0, 1, KIND.OTHER, FLASH);
  } else {
    put(o, x - 0.07 * k, y0 + 0.42 * k, z, 0.07 * k, 0.42 * k, 0.07 * k, tr[0], tr[1], tr[2], 1, 0, 0, 0, 1, KIND.OTHER, FLASH);
    put(o, x + 0.07 * k, y0 + 0.42 * k, z, 0.07 * k, 0.42 * k, 0.07 * k, tr[0], tr[1], tr[2], 1, 0, 0, 0, 1, KIND.OTHER, FLASH);
    put(o, x, y0 + 1.15 * k, z, 0.19 * k, 0.32 * k, 0.12 * k, cl[0], cl[1], cl[2], 1, 0, 0, 0, 1, KIND.OTHER, FLASH);
    put(o, x, y0 + 1.6 * k, z, 0.1 * k, 0.12 * k, 0.1 * k, sk[0], sk[1], sk[2], 1, 0, 0, 0, 1, KIND.OTHER, FLASH);
    if (rng() < 0.4) put(o, x, y0 + 1.72 * k, z, 0.17 * k, 0.04 * k, 0.17 * k, 0.5, 0.45, 0.3, 1, 0, 0, 0, 1, KIND.OTHER, FLASH);   // a straw hat
  }
}
// A boat's hull along its own axis (yaw), L long, B broad, H high, lying in the water.
function hull(o, x, d, yaw, L, B, H, col, inside, rng) {
  const ca = Math.cos(yaw), sa = Math.sin(yaw), n = clamp(Math.ceil(L / 0.7), 3, 18);
  const q = quatYaw(-yaw);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n - 0.5, taper = 1 - Math.pow(Math.abs(t) * 2, 3) * 0.75;
    const bx = x + ca * L * t, bd = d + sa * L * t;
    put(o, bx, LV + H * 0.45, -bd, L / n * 0.7, H * 0.5, B * 0.5 * taper, col[0], col[1], col[2], 1, q[0], q[1], q[2], q[3], KIND.OTHER);
    if (inside) put(o, bx, LV + H * 0.92, -bd, L / n * 0.6, 0.03, B * 0.4 * taper, inside[0], inside[1], inside[2], 1, q[0], q[1], q[2], q[3], KIND.OTHER);
  }
}
// A pirogue (a slim flat-bottomed Cajun canoe) or a flat-bottomed skiff with an outboard; maybe a
// fisherman poling it standing up, or sitting with a rod.
const BOATC = [[0.36, 0.26, 0.16], [0.24, 0.3, 0.22], [0.6, 0.6, 0.58], [0.5, 0.52, 0.54]];
function boat(o, f, x, d, yaw, rng, type = 'pirogue', manned = true) {
  const K = 1.6;
  if (type === 'pirogue') {
    hull(o, x, d, yaw, 4.2 * K, 0.7 * K, 0.35 * K, BOATC[Math.floor(rng() * 2)], [0.18, 0.13, 0.08], rng);
    if (manned) {
      person(f, x, LV + 0.3 * K, d, rng, 'stand', K);
      // the push-pole, held aslant
      const lean = rng() < 0.5 ? 1 : -1;
      bar(f, [x + lean * 1.2 * K, LV - 0.2, -d], [x - lean * 0.9 * K, LV + 3 * K, -d], 0.035 * K, [0.5, 0.42, 0.3], 4, KIND.OTHER, FLASH);
    }
  } else {
    hull(o, x, d, yaw, 4.8 * K, 1.5 * K, 0.5 * K, BOATC[2 + Math.floor(rng() * 2)], [0.3, 0.3, 0.3], rng);
    const ca = Math.cos(yaw), sa = Math.sin(yaw);
    put(o, x - ca * 2.5 * K, LV + 0.5 * K, -(d - sa * 2.5 * K), 0.25 * K, 0.35 * K, 0.2 * K, 0.12, 0.12, 0.13, 1, 0, 0, 0, 1, KIND.OTHER);   // the outboard
    if (manned) {
      person(f, x + ca * 0.6 * K, LV + 0.35 * K, d + sa * 0.6 * K, rng, 'sit', K);
      bar(f, [x + ca * 0.8 * K, LV + 1.6 * K, -d], [x + ca * 3.8 * K, LV + 2.6 * K, -(d - 0.8)], 0.02 * K, [0.3, 0.28, 0.25], 3, KIND.OTHER, FLASH);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// THE BAYOU's PLACES, on the far bank in world cells: shacks on stilts (tin roof, a porch with a
// rocking chair and a porch light, a jetty, boats tied up), houseboats, a bait shop with a neon sign,
// crawfish trap floats in the water; and now and then a hunting camp on stilts out in the swamp.
// ---------------------------------------------------------------------------------------------
const SITECELL = 150;
const PLANK = [[0.42, 0.38, 0.32], [0.36, 0.3, 0.24], [0.5, 0.46, 0.4]];
const PAINTS = [[0.5, 0.6, 0.62], [0.62, 0.66, 0.56], [0.72, 0.7, 0.62], [0.58, 0.42, 0.34], [0.44, 0.52, 0.44]];
const TIN = [0.46, 0.47, 0.48], RUST = [0.46, 0.26, 0.14];
const XS2 = { shore: 0, w: [0, 0, 0, 0], t: 0 };
function siteOf(W, i) {
  return cache(W, 60, i, () => {
    const r = makeRng(hashInts(W.ws, 201, i));
    const wx = (i + 0.2 + 0.6 * r()) * SITECELL;
    const x = xAt(W, wx, XS2);
    const bw = x.w[SECT.BAYOU], sw = x.w[SECT.SWAMP], rw = x.w[SECT.RIVER];
    const u = r();
    if (bw > 0.6 && x.shore < 300) {
      if (u > 0.78) return null;
      const type = u < 0.4 ? 'shack' : u < 0.58 ? 'houseboat' : u < 0.68 ? 'bait' : 'jetty';
      return { wx, d: x.shore - (type === 'houseboat' ? 9 : 1), type, seed: hashInts(W.ws, 202, i), w: type === 'bait' ? 12 : 8 };
    }
    if (sw > 0.6 && u < 0.14) return { wx, d: 90 + 160 * r(), type: 'camp', seed: hashInts(W.ws, 202, i), w: 8 };
    if (rw > 0.6 && u < 0.2) return { wx, d: 50 + 60 * r(), type: 'houseboat', seed: hashInts(W.ws, 202, i), w: 8 };
    return null;
  });
}
// Whether a site stands near (wx): the forest's front rank and the islands leave it room.
function nearSite(W, wx, m = 10) {
  const i = Math.floor(wx / SITECELL);
  for (let k = i - 1; k <= i + 1; k++) { const s = siteOf(W, k); if (s && s.type !== 'camp' && Math.abs(s.wx - wx) < s.w / 2 + m) return true; }
  return false;
}
function* stiltShack(ctx, out, W, s, night, camp) {
  const rng = makeRng(s.seed), x = s.wx - ctx.x0, d = s.d;
  const o = pen(out, STILL, true), f = pen(out, FLASH, true);
  const yaw = (rng() - 0.5) * 0.4, fl = LV + 1.6 + 0.6 * rng(), w = 6 + 3 * rng(), dep = 5 + 1.5 * rng(), h = 2.5;
  const wall = rng() < 0.55 ? PLANK[Math.floor(rng() * 3)] : PAINTS[Math.floor(rng() * PAINTS.length)];
  const rusty = rng() < 0.5;
  const s0 = Math.max(0.16, 0.0055 * d) * dkOf(out);
  const Fm = frame(x, fl, d, yaw), { E, F, P } = Fm;
  // stilts, under the house and the porch
  for (const lx of [-w / 2, -w / 6, w / 6, w / 2]) for (const lf of [-dep / 2, dep / 2, dep / 2 + 2]) {
    const p = P(lx, 0, lf);
    bar(o, [p[0], LV - 0.3, p[2]], [p[0], fl, p[2]], Math.max(0.09, 0.0012 * d), [0.24, 0.2, 0.16], 2, KIND.BUILDING);
  }
  // the floor and the porch deck
  yield* panel(o, P(-w / 2 - 0.2, 0, dep / 2 + 2.2), E, neg(F), w + 0.4, dep + 2.2, s0, () => [0.3, 0.25, 0.2], KIND.BUILDING, 0.4);
  // the house, its windows and door on the porch side
  yield* box(o, x, fl, d, w, dep, h, yaw, wall, rusty ? RUST : TIN, {
    s: s0, rh: 1.1 + 0.4 * rng(), night, salt: s.seed, rng,
    win: (a, b, face, len) => {
      if (face === 0 && Math.abs(a - 0.5) * len < 0.5 && b < 0.82) return 2;
      if ((face === 0 || face === 3) && b > 0.35 && b < 0.75) { const u = (a * len) % 3; return u > 0.9 && u < 2 ? 1 : 0; }
      if ((face === 1 || face === 2) && b > 0.35 && b < 0.75 && Math.abs(a - 0.5) < 0.15) return 1;
      return 0;
    },
    roofFn: (a, b, tone) => { const c = rusty ? mix3(TIN, RUST, 0.4 + 0.5 * noise1(a * 9, s.seed)) : TIN; const ribs = (Math.floor(a * (w + 1) * 3) & 1) ? 0.85 : 1; return mul3(c, tone * ribs); },
  });
  // the porch roof (a lean-to of tin) on posts, a rail, the rocking chair and the porch light
  const pr = P(-w / 2, h - 0.1, dep / 2), V = [F[0] * 0.98, -0.2, F[2] * 0.98];
  yield* panel(o, pr, E, V, w, 2.3, s0, (a) => mul3(rusty ? RUST : TIN, 0.9 * ((Math.floor(a * w * 3) & 1) ? 0.85 : 1)), KIND.BUILDING, 0.12);
  for (const lx of [-w / 2 + 0.1, 0, w / 2 - 0.1]) { const p = P(lx, 0, dep / 2 + 2.1); bar(o, p, [p[0], p[1] + h - 0.5, p[2]], Math.max(0.06, 0.001 * d), [0.4, 0.36, 0.3], 2); }
  { const a = P(-w / 2, 0.9, dep / 2 + 2.1), b = P(w / 2, 0.9, dep / 2 + 2.1); bar(o, a, b, Math.max(0.04, 0.0008 * d), [0.44, 0.4, 0.34], 6); }
  const ch = P(-w * 0.25, 0, dep / 2 + 1.2);
  put(o, ch[0], ch[1] + 0.5, ch[2], 0.3, 0.06, 0.3, 0.3, 0.2, 0.12, 1, 0, 0, 0, 1, KIND.OTHER);
  put(o, ch[0], ch[1] + 0.85, ch[2] - 0.25, 0.3, 0.4, 0.05, 0.3, 0.2, 0.12, 1, 0, 0, 0, 1, KIND.OTHER);
  if (rng() < 0.6) person(f, ch[0], ch[1] + 0.05, -ch[2], rng, 'sit', 1.6);
  if (night || rng() < 0.3) { const lp = P(w * 0.15, h - 0.35, dep / 2 + 0.1); lampAt(o, lp[0], lp[1], lp[2], 0.12, LAMP); }
  // a stovepipe; washing on a line (it flutters)
  { const sp = P(w * 0.3, h + 1, -0.5); put(o, sp[0], sp[1], sp[2], 0.1, 0.6, 0.1, 0.15, 0.14, 0.14, 1, 0, 0, 0, 1, KIND.BUILDING); }
  if (rng() < 0.5) {
    const a = P(w / 2 + 0.4, 1.6, dep / 2 + 1.5), b = P(w / 2 + 5, 1.6, dep / 2 + 1);
    bar(o, a, b, 0.02, [0.3, 0.3, 0.3], 3, KIND.OTHER);
    for (let k = 0; k < 4; k++) { const t = (k + 0.5) / 4, c = CLOTH[Math.floor(rng() * CLOTH.length)]; put(o, a[0] + (b[0] - a[0]) * t, 1.2 + fl - 0.4, a[2] + (b[2] - a[2]) * t, 0.3, 0.38, 0.03, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER, FLAG); }
  }
  // the jetty out into the water, a boat tied to it
  const jl = 5 + 6 * rng(), j0 = P(w * 0.3, -0.4, dep / 2 + 2), j1 = [j0[0] + F[0] * jl, j0[1], j0[2] + F[2] * jl];
  yield* panel(o, [j0[0] - 0.7, j0[1], j0[2]], [F[0], 0, F[2]], [1, 0, 0], jl, 1.4, s0, () => jitter3([0.4, 0.34, 0.26], rng), KIND.BUILDING, 0.4);
  for (let k = 0; k <= jl; k += 2.2) for (const sg of [-0.7, 0.7]) bar(o, [j0[0] + F[0] * k + sg, LV - 0.3, j0[2] + F[2] * k], [j0[0] + F[0] * k + sg, j0[1] + (k === 0 ? 0 : 0.3), j0[2] + F[2] * k], 0.08, [0.26, 0.22, 0.17], 2);
  boat(o, f, j1[0] + 2.4, -j1[2] - 1, (rng() - 0.5) * 0.3, rng, rng() < 0.5 ? 'pirogue' : 'skiff', !camp && rng() < 0.3);
  if (!camp && rng() < 0.5) { person(f, j1[0], j0[1] + 0.05, -j1[2] + 0.3, rng, 'sit', 1.6); bar(f, [j1[0], j0[1] + 1.2, j1[2]], [j1[0] + 1.5, j0[1] + 2.6, j1[2] + 2.5], 0.03, [0.3, 0.28, 0.25], 3, KIND.OTHER, FLASH); }
  // crawfish trap floats: a scatter of small white and orange buoys
  if (!camp && rng() < 0.6) {
    const nb = 8 + Math.floor(rng() * 10);
    for (let k = 0; k < nb; k++) {
      const bx = x + (rng() - 0.5) * 50, bd = Math.max(20, d - 12 - rng() * 40), c = rng() < 0.5 ? [0.78, 0.76, 0.7] : [0.8, 0.36, 0.08];
      put(o, bx, LV + 0.1, -bd, 0.22, 0.16, 0.22, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER);
    }
  }
}
function jitter3(c, rng, j = 0.12) { const k = 1 + j * (rng() * 2 - 1); return [c[0] * k, c[1] * k, c[2] * k]; }
function* houseboat(ctx, out, W, s, night) {
  const rng = makeRng(s.seed), x = s.wx - ctx.x0, d = s.d;
  const o = pen(out, STILL, true), f = pen(out, FLASH, true);
  const L = 11 + 5 * rng(), B = 4.5, s0 = Math.max(0.16, 0.0055 * d) * dkOf(out);
  // the pontoon barge, the cabin on it, a deck at each end
  yield* panel(o, [x - L / 2, LV + 0.5, -(d - B / 2)], [1, 0, 0], [0, 1, 0], L, 0.6, s0, () => [0.22, 0.22, 0.24], KIND.OTHER, 0.12);
  yield* panel(o, [x - L / 2, LV + 0.85, -(d - B / 2)], [1, 0, 0], [0, 0, -1], L, B, s0, () => [0.34, 0.3, 0.26], KIND.OTHER, 0.3);
  const wall = PAINTS[Math.floor(rng() * PAINTS.length)];
  yield* box(o, x + 0.5, LV + 0.9, d, L - 4, B - 0.6, 2.3, 0, wall, TIN, {
    s: s0, rh: 0.5, night, salt: s.seed, rng,
    win: (a, b, face, len) => ((face === 0 || face === 3) && b > 0.35 && b < 0.75 && ((a * len) % 2.6) > 0.8 && ((a * len) % 2.6) < 1.9 ? 1 : face === 1 && a > 0.4 && a < 0.6 && b < 0.8 ? 2 : 0),
  });
  for (const lx of [-L / 2 + 0.3, L / 2 - 0.3]) bar(o, [x + lx, LV + 0.9, -(d - B / 2)], [x + lx, LV + 1.9, -(d - B / 2)], 0.05, [0.7, 0.7, 0.68], 2);
  if (night || rng() < 0.4) lampAt(o, x - L / 2 + 1.5, LV + 2.8, -(d - B / 2 - 0.1), 0.11, LAMP);
  if (rng() < 0.55) person(f, x - L / 2 + 1.2, LV + 0.9, d - 1, rng, rng() < 0.5 ? 'sit' : 'stand', 1.6);
  if (rng() < 0.5) boat(o, f, x + L / 2 + 3, d - 2, 0.1, rng, 'skiff', false);
}
function* baitShop(ctx, out, W, s, night) {
  const rng = makeRng(s.seed), x = s.wx - ctx.x0, d = s.d;
  const o = pen(out, STILL, true), f = pen(out, FLASH, true);
  const fl = LV + 1.4, w = 12, dep = 8, h = 3.4, s0 = Math.max(0.16, 0.0055 * d) * dkOf(out);
  for (let lx = -w / 2; lx <= w / 2; lx += w / 4) for (const lf of [-dep / 2, dep / 2, dep / 2 + 3]) bar(o, [x + lx, LV - 0.3, -(d - lf)], [x + lx, fl, -(d - lf)], 0.12, [0.24, 0.2, 0.16], 2);
  yield* panel(o, [x - w / 2 - 0.2, fl, -(d - dep / 2 - 3.2)], [1, 0, 0], [0, 0, -1], w + 0.4, dep + 3.2, s0, () => [0.32, 0.27, 0.21], KIND.BUILDING, 0.4);
  const wall = [0.74, 0.72, 0.64];
  yield* box(o, x, fl, d, w, dep, h, 0, wall, RUST, {
    s: s0, rh: 1.2, night: true, salt: s.seed, rng,
    win: (a, b, face, len) => (face === 0 && b < 0.8 && Math.abs(a - 0.5) * len < 0.6 ? 2 : (face === 0 || face === 1) && b > 0.3 && b < 0.72 && ((a * len) % 3) > 0.7 && ((a * len) % 3) < 2.2 ? 1 : 0),
    roofFn: (a, b, tone) => mul3(mix3(TIN, RUST, 0.5 + 0.4 * noise1(a * 7, s.seed)), tone),
  });
  // the porch (a deep tin roof on posts), a drinks machine glowing, and the neon sign on the roof
  yield* panel(o, [x - w / 2, fl + h - 0.2, -(d - dep / 2)], [1, 0, 0], [0, -0.15, 0.99], w, 3.2, s0, () => mul3(TIN, 0.85), KIND.BUILDING, 0.12);
  for (let lx = -w / 2 + 0.2; lx <= w / 2; lx += w / 3) bar(o, [x + lx, fl, -(d - dep / 2 - 3)], [x + lx, fl + h - 0.6, -(d - dep / 2 - 3)], 0.07, [0.6, 0.58, 0.54], 2);
  put(o, x + w / 2 - 1.2, fl + 0.9, -(d - dep / 2 - 0.6), 0.45, 0.85, 0.3, 1, 0.22, 0.18, 1, 0, 0, 0, 1, KIND.LIGHT);
  // the sign: a board on two posts over the porch roof, with letters of neon (red BAIT, blue LIVE)
  const sy = fl + h + 1.6, sz = -(d - dep / 2 + 0.5);
  yield* panel(o, [x - 3.4, sy - 0.8, sz], [1, 0, 0], [0, 1, 0], 6.8, 1.7, Math.max(0.1, s0 * 0.7), () => [0.1, 0.1, 0.11], KIND.BUILDING, 0.12);
  bar(o, [x - 2.6, fl + h, sz - 0.1], [x - 2.6, sy - 0.8, sz - 0.1], 0.08, [0.3, 0.3, 0.3], 2);
  bar(o, [x + 2.6, fl + h, sz - 0.1], [x + 2.6, sy - 0.8, sz - 0.1], 0.08, [0.3, 0.3, 0.3], 2);
  neon(o, x - 2.9, sy + 0.2, sz + 0.08, 'BAIT', 0.6, [1, 0.16, 0.12]);
  neon(o, x + 0.3, sy - 0.45, sz + 0.08, 'LIVE', 0.42, [0.3, 0.6, 1]);
  for (let k = 0; k < 2; k++) person(f, x - 2 + k * 3.5, fl + 0.05, d - dep / 2 - 1.5, rng, 'stand', 1.6);
  boat(o, f, x + 2, d - dep / 2 - 9, 0.05, rng, 'skiff', false);
  boat(o, f, x - 4, d - dep / 2 - 8, -0.08, rng, 'skiff', false);
}
// Neon letters: each a few bright strokes on a 3 x 5 grid (only the letters the signs use).
const GLYPH = { B: ['110', '101', '110', '101', '110'], A: ['010', '101', '111', '101', '101'], I: ['111', '010', '010', '010', '111'], T: ['111', '010', '010', '010', '010'], L: ['100', '100', '100', '100', '111'], V: ['101', '101', '101', '101', '010'], E: ['111', '100', '110', '100', '111'], S: ['011', '100', '010', '001', '110'], O: ['111', '101', '101', '101', '111'], P: ['110', '101', '110', '100', '100'], C: ['011', '100', '100', '100', '011'], F: ['111', '100', '110', '100', '100'], R: ['110', '101', '110', '101', '101'], D: ['110', '101', '101', '101', '110'], N: ['101', '111', '111', '101', '101'], K: ['101', '110', '100', '110', '101'], U: ['101', '101', '101', '101', '111'], G: ['011', '100', '101', '101', '011'] };
function neon(o, x, y, z, text, hgt, c) {
  const cell = hgt / 5;
  let cx = x;
  for (const ch of text) {
    const g = GLYPH[ch];
    if (g) for (let r = 0; r < 5; r++) for (let k = 0; k < 3; k++) if (g[r][k] === '1') put(o, cx + k * cell, y - r * cell, z, cell * 0.55, cell * 0.55, 0.03, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.LIGHT);
    cx += cell * 4;
  }
}
function* jetty(ctx, out, W, s, night) {
  const rng = makeRng(s.seed), x = s.wx - ctx.x0, d = s.d;
  const o = pen(out, STILL, true), f = pen(out, FLASH, true), s0 = Math.max(0.16, 0.0055 * d) * dkOf(out);
  const jl = 10 + 12 * rng();
  yield* panel(o, [x - 0.8, LV + 0.9, -d], [0, 0, 1], [1, 0, 0], jl, 1.6, s0, () => jitter3([0.42, 0.36, 0.27], rng), KIND.BUILDING, 0.4);
  for (let k = 0; k <= jl; k += 2.4) for (const sg of [-0.8, 0.8]) bar(o, [x + sg, LV - 0.3, -(d - k)], [x + sg, LV + 1.6, -(d - k)], 0.09, [0.26, 0.22, 0.17], 2);
  if (night) lampAt(o, x + 0.8, LV + 2.2, -(d - jl), 0.1, LAMP);
  const n = 1 + Math.floor(rng() * 3);
  for (let k = 0; k < n; k++) boat(o, f, x + (k % 2 ? 3 : -3) * (1 + k * 0.3), d - 3 - k * 4, (rng() - 0.5) * 0.3, rng, rng() < 0.5 ? 'pirogue' : 'skiff', false);
  if (rng() < 0.7) { person(f, x, LV + 0.95, d - jl + 0.4, rng, 'stand', 1.6); bar(f, [x, LV + 3, -(d - jl)], [x + 2, LV + 4.2, -(d - jl - 2.5)], 0.03, [0.3, 0.28, 0.25], 3, KIND.OTHER, FLASH); }
}
function* sites(ctx, out, W, dLo, dHi, night) {
  for (const { i } of cellsAround(ctx, SITECELL, 30)) {
    const s = siteOf(W, i);
    if (!s || s.d < dLo || s.d >= dHi) continue;
    if (s.wx + 30 < ctx.x0 || s.wx - 30 > ctx.x0 + ctx.length) continue;
    if (s.type === 'camp' && walkNear(W, s.wx, s.d, 20)) continue;
    if (s.type === 'shack' || s.type === 'camp') yield* stiltShack(ctx, out, W, s, night, s.type === 'camp');
    else if (s.type === 'houseboat') yield* houseboat(ctx, out, W, s, night);
    else if (s.type === 'bait') yield* baitShop(ctx, out, W, s, night);
    else yield* jetty(ctx, out, W, s, night);
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// THE HIGHER GROUND's PLACES, one to a HCELL-metre cell well inside a HIGH section:
//   alley     an oak alley: two rows of live oaks hung with moss, square to the line, their crowns
//             meeting over a shell path, and at its end the raised plantation house (a white
//             colonnade the height of both storeys, galleries, a hipped slate roof, dormers)
//   town      the edge of town: a street along the line, gas lamps (they burn day and night, and
//             chase at the music's tempo), shotgun houses and Creole cottages in faded colours with
//             porches and shutters, a townhouse with a gallery of iron lace
//   cemetery  an above-ground cemetery: a whitewashed wall, rows of white tombs, mossy oaks
//   levee     the river's levee, a long grass bank, cattle on it, and over it now and then the
//             upper works of a ship on the river behind
// Live oaks stand everywhere else on the higher ground (highOaks), kept off the places (hiBlock).
// ---------------------------------------------------------------------------------------------
const HCELL = 420;
const XH2 = { shore: 0, w: [0, 0, 0, 0], t: 0 };
function hiSiteOf(W, i) {
  return cache(W, 70, i, () => {
    const wx = (i + 0.5) * HCELL;
    for (const e of [-160, 0, 160]) if (xAt(W, wx + e, XH2).w[SECT.HIGH] < 0.85) return null;
    const r = makeRng(hashInts(W.ws, 301, i)), u = r();
    const type = u < 0.3 ? 'alley' : u < 0.62 ? 'town' : u < 0.83 ? 'cemetery' : 'levee';
    return { wx, type, seed: hashInts(W.ws, 302, i), ship: r() < 0.6 };
  });
}
function hiSiteNear(W, wx) { const s = hiSiteOf(W, Math.floor(wx / HCELL)); return s && Math.abs(wx - s.wx) < HCELL / 2 ? s : null; }
function hiBlock(W, wx, d) {
  const s = hiSiteNear(W, wx);
  if (!s) return false;
  const dx = Math.abs(wx - s.wx);
  if (s.type === 'alley') return dx < 42 && d < 240;
  if (s.type === 'town') return d < 60 && dx < 200;
  if (s.type === 'cemetery') return d < 140 && dx < 160;
  return d > 100 && d < 180;
}
function leveeAt(W, wx, d) {
  if (d < 110 || d > 175) return 0;
  const s = hiSiteNear(W, wx);
  if (!s || s.type !== 'levee') return 0;
  const e = smooth(HCELL / 2, HCELL / 2 - 70, Math.abs(wx - s.wx));
  return 7 * e * (smooth(116, 136, d) - smooth(146, 166, d));
}
const WHITE = [0.78, 0.77, 0.72], SLATE = [0.24, 0.25, 0.27], SHUTTER = [0.16, 0.3, 0.2];
const FADED = [[0.74, 0.54, 0.52], [0.56, 0.68, 0.58], [0.78, 0.7, 0.46], [0.62, 0.56, 0.68], [0.52, 0.62, 0.7], [0.76, 0.72, 0.62], [0.7, 0.46, 0.36]];
// A round column from y0 to y1 at (x, z), radius r: a lit and a shaded half.
function column(o, x, y0, y1, z, r, c, px) {
  const n = clamp(Math.ceil((y1 - y0) * px / 14), 1, 10), sl = (y1 - y0) / n * 0.62;
  for (let i = 0; i < n; i++) {
    const y = y0 + (y1 - y0) * (i + 0.5) / n;
    put(o, x - r * 0.25, y, z, r * 0.7, Math.max(sl, r), r * 0.7, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.BUILDING);
    put(o, x + r * 0.35, y, z - r * 0.1, r * 0.55, Math.max(sl, r), r * 0.6, c[0] * 0.62, c[1] * 0.62, c[2] * 0.64, 1, 0, 0, 0, 1, KIND.BUILDING);
  }
}
function* plantation(ctx, out, W, x, d, rng, night) {
  const o = pen(out, STILL, false), px = PXM / d, s0 = Math.max(0.2, 0.005 * d) * dkOf(out);
  const y0 = heightAt(W, ctx.x0 + x, d), w = 26, dep = 16, base = 2.6, h = 7.4;
  const win = (a, b, face, len) => {
    if (face === 0 || face === 3) { const u = (a * len) % 3.6; if (u > 1.3 && u < 2.3 && b > 0.18 && b < 0.82) return 1; if ((u > 0.9 && u < 1.3) || (u > 2.3 && u < 2.7)) return b > 0.18 && b < 0.82 ? 3 : 0; }
    if ((face === 1 || face === 2) && b > 0.2 && b < 0.8) { const u = (a * len) % 4; return u > 1.5 && u < 2.5 ? 1 : 0; }
    return 0;
  };
  // the raised ground floor (plastered brick), the house, its hipped roof
  yield* box(o, x, y0, d, w, dep, base, 0, [0.66, 0.6, 0.54], SLATE, { s: s0, noRoof: true, rng, win: (a, b, f, len) => ((a * len) % 3.6 > 1.4 && (a * len) % 3.6 < 2.2 && b > 0.2 && b < 0.8 ? 1 : 0), night, salt: 7 });
  yield* box(o, x, y0 + base, d, w, dep, h, 0, WHITE, SLATE, { s: s0, rh: 4.2, ov: 0.6, rng, win, trim: SHUTTER, night, salt: 11 });
  // the galleries: floors at both storeys, the giant colonnade, rails, the gallery's roof
  const fz = -(d - dep / 2 - 3.6), gz0 = -(d - dep / 2);
  for (const gy of [base, base + h * 0.52]) {
    yield* panel(o, [x - w / 2, y0 + gy, gz0], [1, 0, 0], [0, 0, 1], w, 3.6, s0, () => [0.56, 0.54, 0.5], KIND.BUILDING, 0.3);
    bar(o, [x - w / 2, y0 + gy + 1, fz], [x + w / 2, y0 + gy + 1, fz], Math.max(0.05, 0.6 / px), WHITE, 10);
  }
  yield* panel(o, [x - w / 2 - 0.4, y0 + base + h + 0.1, gz0], [1, 0, 0], [0, -0.12, 0.99], w + 0.8, 4.2, s0, () => mul3(SLATE, 0.8), KIND.BUILDING, 0.12);
  const nc = 8;
  for (let k = 0; k < nc; k++) column(o, x - w / 2 + 0.6 + k * (w - 1.2) / (nc - 1), y0, y0 + base + h, fz, Math.max(0.42, 0.9 / px), [0.8, 0.79, 0.75], px);
  // dormers on the roof's front slope, two chimneys
  for (const lx of [-7, 0, 7]) yield* box(o, x + lx, y0 + base + h + 1.2, d - 1.5, 1.8, 1.6, 1.6, 0, WHITE, SLATE, { s: s0 * 0.8, rh: 0.9, rng, win: (a, b, f) => (f === 0 && a > 0.25 && a < 0.75 && b > 0.2 ? 1 : 0), night, salt: 13 + lx });
  for (const lx of [-9, 9]) put(o, x + lx, y0 + base + h + 4.2, -d, 0.6, 1.4, 0.6, 0.5, 0.36, 0.3, 1, 0, 0, 0, 1, KIND.BUILDING);
  if (night) { lampAt(o, x - 1.6, y0 + base + 2.4, fz + 3.2, 0.12); lampAt(o, x + 1.6, y0 + base + 2.4, fz + 3.2, 0.12); }
}
function* oakAlley(ctx, out, W, s, dLo, dHi, night) {
  const rng = makeRng(s.seed);
  // (five pairs, 20 m either side of the path, so the house at its end shows down the alley and,
  // over the near crowns' moss, from the sides of the pass)
  for (let k = 0; k < 5; k++) for (const sg of [-1, 1]) {
    const d = 42 + 25 * k + (rng() - 0.5) * 2;
    const t = { wx: s.wx + sg * (20 + (rng() - 0.5) * 2), d, sp: 'oak', H: 15 + 3 * rng(), W: 15 + 2 * rng(), seed: hashInts(s.seed, k, sg + 5), moss: 0.85, mossFloor: 1.6,
      g: 1 + 2 * ((k + (sg > 0 ? 1 : 0)) & 1) };
    t.y = heightAt(W, t.wx, d);
    if (d >= dLo && d < dHi) yield* drawTree(ctx, out, W, t, false);
  }
  // the shell path up the middle
  const o = pen(out, STILL, false), x = s.wx - ctx.x0;
  for (let d = Math.max(dLo, 26); d < Math.min(dHi, 196); d += Math.max(1.2, d * 0.02)) {
    const k = 0.85 + 0.3 * noise1(d / 3, s.seed);
    put(o, x + (rng() - 0.5) * 0.6, heightAt(W, s.wx, d) + 0.04, -d, 2.2, 0.04, Math.max(0.8, d * 0.012), 0.62 * k, 0.58 * k, 0.5 * k, 1, 0, 0, 0, 1, KIND.GROUND);
    if (out.due()) yield;
  }
  if (205 >= dLo && 205 < dHi) yield* plantation(ctx, out, W, x, 205, rng, night);
}
// The edge of town.
function* shotgun(o, x, y0, d, rng, night, s0, px, dbl) {
  const w = dbl ? 7.6 : 4.8, dep = 14, h = 3.7, raise = 0.9;
  const wall = FADED[Math.floor(rng() * FADED.length)], trim = rng() < 0.5 ? WHITE : SHUTTER;
  const roof = rng() < 0.5 ? [0.3, 0.3, 0.32] : [0.24, 0.34, 0.3];
  for (const lx of [-w / 2 + 0.3, w / 2 - 0.3]) put(o, x + lx, y0 + raise / 2, -(d - dep / 2), 0.25, raise / 2, 0.25, 0.5, 0.36, 0.3, 1, 0, 0, 0, 1, KIND.BUILDING);
  yield* box(o, x, y0 + raise, d, w, dep, h, 0, wall, roof, {
    s: s0, rh: 2.2, ov: 0.5, gableFront: true, rng, night, salt: Math.floor(x * 7), trim,
    win: (a, b, face, len) => {
      if (face !== 0) return face === 1 || face === 2 ? ((a * len) % 4 > 1.4 && (a * len) % 4 < 2.4 && b > 0.25 && b < 0.8 ? 1 : 0) : 0;
      const u = a * len, door = dbl ? [1.2, 2.4, 5.2, 6.4] : [0.6, 1.8, 2.8, 4];
      if (u > door[0] && u < door[1]) return b < 0.82 ? 2 : 0;
      if (u > door[2] && u < door[3]) return b > 0.25 && b < 0.82 ? 1 : 0;
      if ((u > door[1] && u < door[1] + 0.35) || (u > door[3] && u < door[3] + 0.35)) return b < 0.82 ? 3 : 0;
      return 0;
    },
  });
  // the porch: deck, turned posts, gingerbread brackets under the eave
  const pz = -(d - dep / 2 - 1.9);
  yield* panel(o, [x - w / 2, y0 + raise, -(d - dep / 2)], [1, 0, 0], [0, 0, 1], w, 1.9, s0, () => [0.4, 0.38, 0.35], KIND.BUILDING, 0.3);
  for (const lx of [-w / 2 + 0.15, w / 2 - 0.15]) {
    bar(o, [x + lx, y0 + raise, pz], [x + lx, y0 + raise + h - 0.2, pz], Math.max(0.07, 0.6 / px), WHITE, 3);
    put(o, x + lx + (lx < 0 ? 0.35 : -0.35), y0 + raise + h - 0.45, pz, 0.35, 0.25, 0.04, WHITE[0], WHITE[1], WHITE[2], 1, 0, 0, 0, 1, KIND.BUILDING);
  }
  bar(o, [x - w / 2, y0 + raise + h - 0.15, pz], [x + w / 2, y0 + raise + h - 0.15, pz], 0.08, WHITE, 4);
  put(o, x, y0 + raise / 2, pz + 0.3, 0.7, raise / 2, 0.4, 0.5, 0.48, 0.44, 1, 0, 0, 0, 1, KIND.BUILDING);   // the steps
}
function* creole(o, x, y0, d, rng, night, s0) {
  const w = 10 + 2 * rng(), dep = 8, h = 3.4;
  const wall = FADED[Math.floor(rng() * FADED.length)], trim = rng() < 0.6 ? SHUTTER : [0.5, 0.2, 0.15];
  yield* box(o, x, y0, d, w, dep, h, 0, wall, rng() < 0.5 ? SLATE : [0.4, 0.22, 0.16], {
    s: s0, rh: 3.8, ov: 0.8, rng, night, salt: Math.floor(x * 5), trim,
    win: (a, b, face, len) => {
      if (face !== 0) return 0;
      const u = (a * len) % (len / 4), c = len / 8;
      if (Math.abs(u - c) < 0.55) return b < 0.82 ? (night ? 1 : 2) : 0;
      if (Math.abs(u - c) < 1.1) return b < 0.82 ? 3 : 0;
      return 0;
    },
  });
}
function* townhouse(o, x, y0, d, rng, night, s0, px) {
  const w = 8.5, dep = 12, h = 7.4;
  const wall = FADED[Math.floor(rng() * FADED.length)];
  yield* box(o, x, y0, d, w, dep, h, 0, wall, SLATE, {
    s: s0, rh: 1.4, rng, night, salt: Math.floor(x * 3), trim: SHUTTER,
    win: (a, b, face, len) => {
      if (face !== 0) return 0;
      const u = (a * len) % (len / 3), c = len / 6;
      const row = b < 0.48 ? 0 : 1, bb = row ? (b - 0.5) / 0.5 : b / 0.48;
      if (Math.abs(u - c) < 0.5) return bb < 0.85 ? (row || night ? 1 : 2) : 0;
      if (Math.abs(u - c) < 0.95) return bb < 0.85 ? 3 : 0;
      return 0;
    },
  });
  // the gallery: a deck at the first floor on slender iron posts, its railing and frieze of iron
  // lace (a dark pattern of small strokes), ferns hanging from it
  const gz = -(d - dep / 2 - 2.6), IRON = [0.06, 0.06, 0.07];
  yield* panel(o, [x - w / 2, y0 + 3.6, -(d - dep / 2)], [1, 0, 0], [0, 0, 1], w, 2.6, s0, () => [0.32, 0.3, 0.28], KIND.BUILDING, 0.3);
  for (let k = 0; k <= 3; k++) bar(o, [x - w / 2 + k * w / 3, y0, gz], [x - w / 2 + k * w / 3, y0 + 7.2, gz], Math.max(0.05, 0.5 / px), IRON, 4);
  for (let lx = -w / 2 + 0.15; lx < w / 2; lx += 0.3) {
    const k = Math.sin(lx * 9) * 0.5 + 0.5;
    put(o, x + lx, y0 + 4.05 + 0.25 * k, gz, 0.08, 0.28, 0.03, IRON[0], IRON[1], IRON[2], 1, 0, 0, 0, 1, KIND.BUILDING);
    put(o, x + lx, y0 + 6.85 - 0.12 * k, gz, 0.1, 0.12, 0.03, IRON[0], IRON[1], IRON[2], 1, 0, 0, 0, 1, KIND.BUILDING);
  }
  bar(o, [x - w / 2, y0 + 4.6, gz], [x + w / 2, y0 + 4.6, gz], 0.05, IRON, 6);
  for (let k = 0; k < 3; k++) put(o, x - w / 2 + (k + 0.5) * w / 3, y0 + 6.2, gz + 0.1, 0.35, 0.3, 0.35, 0.16, 0.32, 0.12, 1, 0, 0, 0, 1, KIND.OTHER);
  yield* panel(o, [x - w / 2, y0 + 7.25, -(d - dep / 2)], [1, 0, 0], [0, -0.1, 0.99], w, 2.7, s0, () => [0.3, 0.3, 0.32], KIND.BUILDING, 0.12);
}
function* townEdge(ctx, out, W, s, dLo, dHi, night) {
  const rng = makeRng(s.seed), x0 = ctx.x0, L = ctx.length;
  const o = pen(out, STILL, false), f = pen(out, FLASH, false);
  const xa = Math.max(x0, s.wx - 200), xb = Math.min(x0 + L, s.wx + 200);
  if (xb <= xa) return;
  // the street and its sidewalk, in pieces along the line (each chunk lays its own)
  if (dLo <= 31) {
    for (let wx = xa; wx < xb; wx += 2.2) {
      for (let d = 31.5; d < 42; d += 1.6) {
        const side = d > 39.5, k = 0.9 + 0.2 * noise2(wx / 2, d, s.seed);
        const c = side ? [0.5, 0.49, 0.46] : [0.17, 0.17, 0.18];
        out(wx - x0, heightAt(W, wx, d) + 0.22, -d, 1.4, 0.04, 1.05, c[0] * k, c[1] * k, c[2] * k, 1, 0, 0, 0, 1, KIND.GROUND);
      }
      // the kerb: a pale line between the street and the sidewalk
      out(wx - x0, heightAt(W, wx, 39.4) + 0.3, -39.4, 1.3, 0.07, 0.1, 0.6, 0.59, 0.55, 1, 0, 0, 0, 1, KIND.GROUND);
      if (out.due()) yield;
    }
  }
  // gas lamps along the sidewalk, every 24 m of world x: they burn day and night, and chase
  if (dLo <= 41 && dHi > 41) {
    for (let k = Math.ceil(xa / 24); k * 24 < xb; k++) {
      const lx = k * 24 - x0, y0 = heightAt(W, k * 24, 41);
      bar(o, [lx, y0, -41], [lx, y0 + 3.3, -41], 0.07, [0.08, 0.12, 0.09], 3, KIND.MAST);
      for (const [ox, oz] of [[-0.18, 0], [0.18, 0]]) put(o, lx + ox, y0 + 3.6, -41 + oz, 0.03, 0.25, 0.03, 0.08, 0.12, 0.09, 1, 0, 0, 0, 1, KIND.MAST);
      put(o, lx, y0 + 3.95, -41, 0.26, 0.08, 0.26, 0.08, 0.12, 0.09, 1, 0, 0, 0, 1, KIND.MAST);
      lampAt(pen(out, 0, false), lx, y0 + 3.6, -40.9, 0.13, [1, 0.8, 0.46], CHASE);
    }
  }
  // the houses along the far side of the street, fronts at the sidewalk
  const s0 = Math.max(0.16, 0.0085 * 50) * dkOf(out), px = PXM / 50;
  let cx = s.wx - 196;
  const hr = makeRng(hashInts(s.seed, 9));
  while (cx < s.wx + 196) {
    const u = hr(), type = u < 0.45 ? 'shot' : u < 0.58 ? 'dbl' : u < 0.8 ? 'creole' : 'town';
    const w = type === 'shot' ? 4.8 : type === 'dbl' ? 7.6 : type === 'creole' ? 11 : 8.5;
    const dep = type === 'creole' ? 8 : type === 'town' ? 12 : 14;
    const hx = cx + w / 2, hd = 44 + dep / 2 + (type === 'creole' ? 0 : 1.5), seed = hashInts(s.seed, Math.round(hx));
    cx += w + 1.6 + 1.6 * hr();
    if (hx + w < x0 - 2 || hx - w > x0 + L + 2 || hd < dLo || hd >= dHi) continue;
    const r2 = makeRng(seed), y0 = heightAt(W, hx, hd);
    // (each house answers the beat as a tree does, in one of two groups by its place)
    const g = pen(out, grove(((Math.round(hx / 7)) & 1) * 2), false);
    if (type === 'shot' || type === 'dbl') yield* shotgun(g, hx - x0, y0, hd, r2, night, s0, px, type === 'dbl');
    else if (type === 'creole') yield* creole(g, hx - x0, y0, hd, r2, night, s0);
    else yield* townhouse(g, hx - x0, y0, hd, r2, night, s0, px);
    if (r2() < 0.35) person(f, hx - x0 + (r2() - 0.5) * 3, y0 + 0.05, 41.5 + r2() * 2, r2, 'stand', 1.6);
  }
  // live oaks along the line's side of the street, their limbs out over it and moss hanging from
  // them (the St. Charles Avenue look), one every 40 m or so between the lamps
  if (dLo <= 32 && dHi > 32) {
    for (let k = Math.ceil((s.wx - 190) / 42); k * 42 < s.wx + 190; k++) {
      const r2 = makeRng(hashInts(s.seed, 61, k));
      if (r2() < 0.2) continue;
      const t = { wx: k * 42 + 12 + 10 * r2(), d: 31 + 2 * r2(), sp: 'oak', H: 14 + 4 * r2(), W: 12 + 4 * r2(), seed: hashInts(s.seed, 62, k), moss: 0.9, mossFloor: 2.4,
        g: 1 + 2 * (k & 1) };
      t.y = heightAt(W, t.wx, t.d);
      yield* drawTree(ctx, out, W, t, false);
    }
  }
  // a second street's roofs behind, lower and plainer
  if (dLo <= 75 && dHi > 75) {
    for (let k = Math.ceil((s.wx - 190) / 13); k * 13 < s.wx + 190; k++) {
      const hx = k * 13 + 3 * Math.sin(k * 3.3), hd = 72 + 6 * Math.sin(k * 1.7);
      if (hx < x0 - 8 || hx > x0 + L + 8) continue;
      const r2 = makeRng(hashInts(s.seed, 77, k));
      yield* box(o, hx - x0, heightAt(W, hx, hd), hd, 8 + 3 * r2(), 9, 3.4 + 3 * (r2() < 0.3 ? 1 : 0), 0, FADED[Math.floor(r2() * FADED.length)], [0.28, 0.28, 0.3], { s: Math.max(0.3, 0.009 * hd) * dkOf(out), rh: 2.4, rng: r2, night, salt: k, win: (a, b, fc, len) => (fc === 0 && (a * len) % 3 > 1 && (a * len) % 3 < 2 && b > 0.3 && b < 0.8 ? 1 : 0) });
    }
  }
}
function* cemetery(ctx, out, W, s, dLo, dHi, night) {
  const rng = makeRng(s.seed), x0 = ctx.x0, L = ctx.length;
  const o = pen(out, STILL, false);
  const xa = Math.max(x0, s.wx - 150), xb = Math.min(x0 + L, s.wx + 150);
  if (xb <= xa) return;
  // the mossy oaks among the tombs (first: the tombs must not take their allowance)
  for (let k = 0; k < 6; k++) {
    const t = { wx: s.wx + (k / 5 - 0.5) * 250 + (rng() - 0.5) * 20, d: 40 + rng() * 25, sp: 'oak', H: 15 + 3 * rng(), W: 14 + 3 * rng(), seed: hashInts(s.seed, 55, k), moss: 1, g: 1 + 2 * (k & 1) };
    t.y = heightAt(W, t.wx, t.d);
    if (t.d >= dLo && t.d < dHi) yield* drawTree(ctx, out, W, t, false);
  }
  // the wall
  if (dLo <= 31 && dHi > 31) {
    for (let wx = Math.ceil(xa / 1.4) * 1.4; wx < xb; wx += 1.4) {
      const y0 = heightAt(W, wx, 31), pier = Math.abs(((wx % 14) + 14) % 14 - 7) < 0.5;
      const gate = Math.abs(wx - s.wx) < 2.5;
      if (gate && !pier) continue;
      const hh = pier ? 2.2 : 1.7, k = 0.85 + 0.15 * noise1(wx / 3, s.seed);
      put(o, wx - x0, y0 + hh / 2, -31, 0.8, hh / 2, 0.3, 0.74 * k, 0.73 * k, 0.68 * k, 1, 0, 0, 0, 1, KIND.BUILDING);
      if (out.due()) yield;
    }
  }
  // the tombs, in rows
  const T = 1.3;
  for (let row = 0; row < 12; row++) {
    const d = 38 + row * 7.5;
    if (d < dLo || d >= dHi) continue;
    for (let k = Math.ceil((s.wx - 140) / 4.6); k * 4.6 < s.wx + 140; k++) {
      const wx = k * 4.6 + (row & 1) * 1.5, r2 = makeRng(hashInts(s.seed, row, k));
      if (wx < x0 - 4 || wx > x0 + L + 4 || r2() < 0.22 || Math.abs(wx - s.wx) < 3) continue;
      const y0 = heightAt(W, wx, d), u = r2();
      const c = mix3(WHITE, [0.56, 0.56, 0.53], r2() * 0.7);
      const w = (1.8 + 0.8 * r2()) * T, dep = (2.6 + 0.6 * r2()) * T, h = (u < 0.15 ? 3.2 : 1.6 + 0.8 * r2()) * T;
      yield* box(o, wx - x0, y0, d, w, dep, h, 0, c, mul3(c, 0.9), { s: Math.max(0.2, 0.0045 * d) * dkOf(out), rh: 0.5 * T, ov: 0.1, gableFront: true, rng: r2, win: (a, b, f) => (f === 0 && a > 0.3 && a < 0.7 && b > 0.3 && b < 0.75 ? 2 : 0) });
      if (u < 0.35) {
        // a cross on top
        const top = y0 + h + 0.5 * T;
        put(o, wx - x0, top + 0.5 * T, -(d - dep / 2 + 0.3), 0.07 * T, 0.5 * T, 0.07 * T, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.BUILDING);
        put(o, wx - x0, top + 0.7 * T, -(d - dep / 2 + 0.3), 0.3 * T, 0.07 * T, 0.07 * T, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.BUILDING);
      }
    }
  }
}
// Cattle: Angus black, a red Hereford with its white face, a grey Brahman with its hump.
const COWS = [[0.1, 0.085, 0.075], [0.42, 0.23, 0.13], [0.64, 0.61, 0.55]];
// A cow, K times life size, facing dir along the line, grazing or with its head up: a barrel lit
// along the back and dark under the belly, four legs (the far pair darker), neck, head and muzzle,
// ears, tail, and its shadow on the grass. (It was a body splat 2 m long, a head and two legs: a
// brown glow on the levee.)
function cow(o, x, y, d, K, kind, dir, graze, rng) {
  const c = COWS[kind], z = -d, top = [Math.min(0.78, c[0] * 1.22 + 0.03), Math.min(0.78, c[1] * 1.22 + 0.03), Math.min(0.78, c[2] * 1.22 + 0.03)], bel = mul3(c, 0.5);
  const P = (lx, ly, lz, sx, sy, sz, col, vx = 1, vy = 0) => {
    const l = Math.hypot(vx, vy), q = vy ? quatXTo(dir * vx / l, vy / l, 0) : Q_ID;
    put(o, x + dir * lx * K, y + ly * K, z + lz * K, sx * K, sy * K, sz * K, col[0], col[1], col[2], 1, q[0], q[1], q[2], q[3], KIND.OTHER, FLASH);
  };
  put(o, x, y + 0.07, z + 0.1 * K, 1.0 * K, 0.03, 0.42 * K, 0.03, 0.045, 0.02, 0.62, 0, 0, 0, 1, KIND.GROUND, STILL);
  // the far legs, then the body, then the near legs
  P(-0.6, 0.36, -0.17, 0.055, 0.36, 0.055, bel); P(0.66, 0.36, -0.17, 0.055, 0.36, 0.055, bel);
  // (the barrel in two rows of small splats, so it has an edge: belly dark, flank, the back lit)
  for (let k = 0; k < 6; k++) {
    const lx = -0.66 + 0.262 * k, sag = 0.03 * Math.sin(k * 1.05);
    P(lx, 0.84 - sag, 0, 0.16, 0.13, 0.24, bel); P(lx, 1.04 - sag * 0.5, 0, 0.165, 0.15, 0.26, c);
  }
  P(-0.02, 1.25, 0, 0.6, 0.05, 0.18, top); P(-0.76, 1.13, 0, 0.1, 0.17, 0.2, c);
  if (kind === 2) P(0.5, 1.37, 0, 0.17, 0.11, 0.14, top);
  if (kind === 0 && rng() < 0.4) P(0.05, 0.98, 0.14, 0.11, 0.2, 0.14, [0.66, 0.65, 0.61]);   // a belted one
  P(-0.72, 0.36, 0.17, 0.06, 0.36, 0.06, mul3(c, 0.8)); P(0.56, 0.36, 0.17, 0.06, 0.36, 0.06, mul3(c, 0.8));
  P(-0.9, 0.8, 0, 0.3, 0.028, 0.028, bel, 0.12, -1);
  const face = kind === 1 ? [0.72, 0.7, 0.65] : c, muz = kind === 2 ? [0.2, 0.18, 0.16] : [0.5, 0.42, 0.38];
  if (graze) {
    P(0.93, 0.8, 0, 0.3, 0.13, 0.13, c, 0.5, -1);
    P(1.16, 0.34, 0, 0.19, 0.1, 0.1, face, 0.45, -1); P(1.25, 0.14, 0, 0.07, 0.06, 0.07, muz);
    P(1.02, 0.52, 0.09, 0.07, 0.035, 0.03, bel); P(1.02, 0.52, -0.09, 0.07, 0.035, 0.03, bel);
  } else {
    P(0.9, 1.22, 0, 0.24, 0.14, 0.13, c, 1, 0.5);
    P(1.2, 1.38, 0, 0.19, 0.11, 0.1, face, 1, -0.4); P(1.39, 1.29, 0, 0.07, 0.065, 0.07, muz);
    P(1.06, 1.5, 0.1, 0.09, 0.035, 0.03, bel, 1, 0.3); P(1.06, 1.5, -0.1, 0.09, 0.035, 0.03, bel, 1, 0.3);
  }
}

// ---------------------------------------------------------------------------------------------
// THE HIGHER GROUND'S FOREGROUND. Between the line and the oaks the land was one lawn with palmettos.
// Now: a shell road along the line 27 m out (it swings out to become the town's street), and beyond it, in cells of FLD metres clear of the places, a field of sugar cane
// (rows running away from the line, standing 2.4 m and swaying, part of it cut to stubble with a
// tractor and its cane wagon at the cut's edge) or a pasture behind a white board fence with cattle
// and their egrets. The oaks stand where they stood, in the cane and the grass. The road, the
// field's floor and the stubble are painted into the ground fill too (hiPaint).
// ---------------------------------------------------------------------------------------------
const FLD = 140, FD0 = 32, FD1 = 92, CROW = 2.1, YD0 = 11, YD1 = 23.6, YROW = 1.8;
function roadD(W, wx) {
  const i = Math.floor(wx / HCELL);
  let t = 0;
  for (let k = i - 1; k <= i + 1; k++) { const s = hiSiteOf(W, k); if (s && s.type === 'town') t = Math.max(t, smooth(270, 205, Math.abs(wx - s.wx))); }
  return 27.5 + 8 * t;
}
const XG = { shore: 0, w: [0, 0, 0, 0], t: 0 };
function fieldOf(W, i) {
  return cache(W, 75, i, () => {
    const x0 = i * FLD + 8, x1 = (i + 1) * FLD - 8;
    for (const wx of [x0 - 8, (x0 + x1) / 2, x1 + 8]) { const xi = xAt(W, wx, XG); if (xi.w[SECT.HIGH] < 0.75 || xi.shore > 22) return null; }
    let levee = false;
    for (let k = Math.floor(x0 / HCELL); k <= Math.floor(x1 / HCELL); k++) {
      const s = hiSiteOf(W, k);
      if (!s) continue;
      const hw = s.type === 'town' ? 275 : s.type === 'cemetery' ? 168 : s.type === 'alley' ? 52 : -1;
      if (hw < 0) levee = true;
      else if (x0 < s.wx + hw && x1 > s.wx - hw) return null;
    }
    // (a town's road swings out over 70 m either side of it: no field there)
    for (const k of [Math.floor(x0 / HCELL) - 1, Math.floor(x1 / HCELL) + 1]) { const s = hiSiteOf(W, k); if (s && s.type === 'town' && x0 < s.wx + 275 && x1 > s.wx - 275) return null; }
    const r = makeRng(hashInts(W.ws, 311, i)), u = r();
    const type = levee ? (u < 0.75 ? 'pasture' : null) : u < 0.45 ? 'cane' : u < 0.9 ? 'pasture' : null;
    if (!type) return null;
    const f = { x0, x1, type, seed: hashInts(W.ws, 312, i), c0: 0, c1: 0, oaks: [] };
    if (type === 'cane' && r() < 0.6) {
      const len = (0.25 + 0.35 * r()) * (x1 - x0);
      if (r() < 0.5) { f.c0 = x0 - 1; f.c1 = x0 + len; } else { f.c0 = x1 - len; f.c1 = x1 + 1; }
    }
    for (let oi = Math.floor((x0 - 12) / OAKCELL); oi <= Math.floor((x1 + 12) / OAKCELL); oi++) for (let j = 0; j < 3; j++) {
      const t = oakOf(W, oi, j);
      if (t && t.d < FD1 + 10) f.oaks.push(t);
    }
    return f;
  });
}
function fieldAt(W, wx) { const f = fieldOf(W, Math.floor(wx / FLD)); return f && wx >= f.x0 && wx <= f.x1 ? f : null; }
const SHELL = [0.63, 0.6, 0.52], STRAW = [0.56, 0.5, 0.28], SOIL = [0.17, 0.13, 0.09];
function hiPaint(W, wx, d, c, hi) {
  const rd = roadD(W, wx), t = (rd - 27.5) / 8, hw = 2.2 + 1.8 * t, dd = Math.abs(d - rd);
  if (dd < hw + 0.7) {
    const k = smooth(hw + 0.7, hw - 0.2, dd) * smooth(0.6, 0.9, hi);
    return mix3(c, mix3(SHELL, [0.17, 0.17, 0.18], smooth(0.3, 0.8, t)), k);
  }
  if (t > 0.9 && d > rd && d < 42.5) return [0.5, 0.49, 0.46];
  const f = fieldAt(W, wx);
  if (!f) return c;
  if (d < YD1 + 1) {
    // young cane between the line and the road, in rows along the line: soil, a green line on each row
    if (f.type !== 'cane' || d < YD0 - 1) return c;
    const e = smooth(YD0 - 1, YD0, d) * smooth(YD1 + 1, YD1, d) * smooth(f.x0, f.x0 + 2, wx) * smooth(f.x1, f.x1 - 2, wx), u = ((d - YD0) / YROW) % 1;
    return mix3(c, Math.abs(u - 0.5) < 0.2 ? [0.2, 0.3, 0.1] : mul3(SOIL, 0.9 + 0.3 * noise1(wx / 6, W.ws + 37)), e);
  }
  if (d < FD0 || d > FD1) return c;
  const e = smooth(FD0, FD0 + 1.5, d) * smooth(FD1, FD1 - 3, d) * smooth(f.x0, f.x0 + 2, wx) * smooth(f.x1, f.x1 - 2, wx);
  if (f.type === 'cane') {
    if (wx >= f.c0 && wx < f.c1) { const u = ((wx - f.x0) / CROW) % 1; return mix3(c, Math.abs(u - 0.5) < 0.22 ? STRAW : SOIL, e); }
    return mix3(c, [0.07, 0.1, 0.045], e);
  }
  return mix3(c, mix3([0.24, 0.35, 0.12], [0.37, 0.41, 0.18], noise2(wx / 9, d / 7, W.ws + 38)), e * 0.85);
}
// The shell road's two pale ruts and the grass crown between them, lifted clear of the fill.
function* shellRoad(ctx, out, W) {
  const x0 = ctx.x0, L = ctx.length, o = pen(out, STILL, false);
  for (let wx = Math.ceil(x0 / 1.6) * 1.6; wx < x0 + L; wx += 1.6) {
    const xi = xAt(W, wx, XG);
    if (xi.w[SECT.HIGH] < 0.75) continue;
    const rd = roadD(W, wx), t = (rd - 27.5) / 8;
    if (t > 0.97 || rd < xi.shore + 8) continue;
    const y = heightAt(W, wx, rd) + 0.2, k = 0.9 + 0.2 * noise1(wx / 3.1, W.ws + 39), hw = 2.2 + 1.8 * t;
    for (const sg of [-1, 1]) out(wx - x0, y, -(rd + sg * hw * 0.48), 1.15, 0.03, 0.4 + 0.3 * t, SHELL[0] * k, SHELL[1] * k, SHELL[2] * k, 1, 0, 0, 0, 1, KIND.GROUND);
    if (t < 0.4) out(wx - x0, y + 0.03, -rd, 1.1, 0.04, 0.2, 0.3 * k, 0.36 * k, 0.17 * k, 1, 0, 0, 0, 1, KIND.GROUND);
    if (out.due()) yield;
  }
  // the young cane's rows between the line and the road: knee-high tufts, swaying
  if (ctx.zNear > 10) return;
  const sw = pen(out, SWAY, false);
  for (const { i } of cellsAround(ctx, FLD, 0)) {
    const f = fieldOf(W, i);
    if (!f || f.type !== 'cane') continue;
    for (let row = 0; row * YROW < YD1 - YD0 - 0.5; row++) {
      const d = YD0 + (row + 0.5) * YROW, rb = Math.max(0.03, 0.6 * d / PXM), st = 0.8 + 0.03 * d;
      for (let wx = Math.max(f.x0 + 1, Math.ceil(x0 / st) * st); wx < Math.min(f.x1 - 1, x0 + L); wx += st) {
        const h = hashInts(f.seed, row, Math.round(wx * 4)) / 4294967296, y0 = heightAt(W, wx, d), H = 0.55 + 0.45 * h;
        const jx = (((h * 5) % 1) - 0.5) * 0.6;
        for (const sg of [-1, 0.15, 1]) {
          const lx = sg * (0.12 + 0.34 * ((h * (7 + 3 * sg)) % 1)), len = Math.hypot(lx, H), q = quatXTo(lx / len, H / len, 0), k = 0.85 + 0.4 * ((h * 13) % 1);
          put(sw, wx - x0 + jx + lx * 0.5, y0 + H * 0.5, -(d + (h - 0.5) * 0.5), len * 0.5, rb * 1.6, H * 0.5 / 50, CANE_LF[0] * k * 0.8, CANE_LF[1] * k * 0.85, CANE_LF[2] * k * 0.8, 1, q[0], q[1], q[2], q[3], KIND.OTHER, SWAY);
        }
        if (out.due()) yield;
      }
    }
  }
}
// One cane plant: two stalks and a spray of long arching leaves (full), or, deeper in the row where
// only the row's side shows down the gap, a dark body and a tuft. All of it sways.
const CANE_ST = [0.4, 0.43, 0.2], CANE_LF = [0.4, 0.52, 0.17], CANE_DK = [0.17, 0.3, 0.09];
function canePlant(sw, x, y0, d, r, full, px) {
  const H = 2.5 + 0.6 * r(), rb = Math.max(0.035, 0.75 / px), z = -d;
  const stroke = (ax, ay, bx, by, rr, c, zz = z) => {
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy), q = quatXTo(dx / len, dy / len, 0), my = (ay + by) / 2;
    put(sw, (ax + bx) / 2, my, zz, len * 0.5, rr, Math.max(0.02, my - y0) / 50, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], KIND.OTHER, SWAY);
  };
  if (!full) {
    const k = 0.75 + 0.4 * r();
    put(sw, x, y0 + H * 0.45, z, 0.42, H * 0.4, H * 0.45 / 50, CANE_DK[0] * k, CANE_DK[1] * k, CANE_DK[2] * k, 1, 0, 0, 0, 1, KIND.OTHER, SWAY);
    stroke(x, y0 + H * 0.6, x + (r() - 0.5) * 1.2, y0 + H, rb * 1.3, mix3(CANE_DK, CANE_LF, 0.3 + 0.6 * r()));
    return;
  }
  for (let k = 0; k < 2; k++) {
    const bx = x + (k - 0.5) * 0.3, lean = (r() - 0.5) * 0.4, kk = 0.8 + 0.3 * r();
    stroke(bx, y0, bx + lean * 0.5, y0 + H * 0.36, rb, mul3(CANE_ST, 0.62 * kk));
    stroke(bx + lean * 0.5, y0 + H * 0.36, bx + lean, y0 + H * 0.72, rb, mul3(CANE_ST, kk));
    // the leaves: from the top of the stalk, up and out, the ends arching over
    for (let j = 0; j < 3; j++) {
      const sg = r() < 0.5 ? -1 : 1, out1 = 0.35 + 0.5 * r(), c = mix3(CANE_DK, CANE_LF, 0.35 + 0.65 * r());
      const ax = bx + lean, ay = y0 + H * (0.6 + 0.12 * j), mx = ax + sg * out1, my = ay + 0.55 + 0.3 * r();
      stroke(ax, ay, mx, my, rb * 0.9, c, z + (r() - 0.5) * 0.3);
      if (j < 2) stroke(mx, my, mx + sg * (0.3 + 0.3 * r()), my - 0.1 - 0.3 * r(), rb * 0.8, mul3(c, 1.12), z + (r() - 0.5) * 0.3);
    }
  }
}
// A tractor and its cane wagon (1.5 times life size), facing dir.
function tractor(o, f, x, y, d, dir, rng) {
  const K = 1.5, z = -d, RED = [0.6, 0.13, 0.08], TYRE = [0.045, 0.045, 0.05];
  const P = (lx, ly, sx, sy, sz, c, lz = 0) => put(o, x + dir * lx * K, y + ly * K, z + lz * K, sx * K, sy * K, sz * K, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER);
  put(o, x - dir * 2.2 * K, y + 0.07, z, 4.4 * K, 0.03, 0.8 * K, 0.03, 0.04, 0.02, 0.6, 0, 0, 0, 1, KIND.GROUND);
  for (const lz of [-0.55, 0.55]) {
    P(-0.75, 0.75, 0.37, 0.37, 0.14, TYRE, lz); P(1.15, 0.42, 0.21, 0.21, 0.1, TYRE, lz);
  }
  P(-0.75, 0.75, 0.14, 0.14, 0.05, [0.7, 0.62, 0.2], 0.62); P(1.15, 0.42, 0.08, 0.08, 0.04, [0.7, 0.62, 0.2], 0.62);
  P(0.45, 1.12, 0.62, 0.2, 0.3, RED); P(0.45, 1.3, 0.58, 0.05, 0.26, mul3(RED, 1.25)); P(1.02, 1.0, 0.1, 0.24, 0.28, mul3(RED, 0.6));
  P(-0.75, 1.3, 0.32, 0.16, 0.42, mul3(RED, 0.8));
  bar(o, [x + dir * 0.75 * K, y + 1.3 * K, z], [x + dir * 0.75 * K, y + 2.25 * K, z], 0.05 * K, [0.1, 0.1, 0.1], 2, KIND.OTHER);
  for (const lx of [-1.2, -0.25]) bar(o, [x + dir * lx * K, y + 1.3 * K, z + 0.5 * K], [x + dir * lx * K, y + 2.5 * K, z + 0.5 * K], 0.04 * K, [0.12, 0.12, 0.12], 2, KIND.OTHER);
  P(-0.72, 2.55, 0.62, 0.045, 0.45, [0.72, 0.71, 0.66]);
  person(f, x - dir * 0.7 * K, y + 1.25 * K, d, rng, 'sit', K * 1.1);
  // the wagon: a bed on four wheels, stakes, a heap of cut cane lying along it
  const wx0 = -5.6, wx1 = -1.9;
  P((wx0 + wx1) / 2, 0.9, (wx1 - wx0) / 2 * 0.6, 0.07, 0.5, [0.3, 0.24, 0.17]);
  bar(o, [x + dir * wx1 * K, y + 0.85 * K, z], [x + dir * -1.1 * K, y + 0.8 * K, z], 0.04 * K, [0.1, 0.1, 0.1], 1, KIND.OTHER);
  for (const lx of [wx0 + 0.6, wx1 - 0.6]) for (const lz of [-0.5, 0.5]) P(lx, 0.42, 0.22, 0.22, 0.1, TYRE, lz);
  for (let k = 0; k < 5; k++) { const lx = wx0 + (wx1 - wx0) * k / 4; bar(o, [x + dir * lx * K, y + 0.9 * K, z + 0.5 * K], [x + dir * lx * K, y + 2.3 * K, z + 0.5 * K], 0.035 * K, [0.34, 0.12, 0.08], 2, KIND.OTHER); }
  for (let k = 0; k < 16; k++) {
    const ly = 1.05 + 1.15 * (k / 15), lx = (wx0 + wx1) / 2 + (rng() - 0.5) * 0.8, tl = (rng() - 0.5) * 0.16, kk = 0.75 + 0.4 * rng();
    const q = quatXTo(1, tl, 0);
    put(o, x + dir * lx * K, y + ly * K, z + (rng() - 0.5) * 0.5 * K, (1.3 + 0.5 * rng()) * K, 0.045 * K, 0.07 * K, CANE_ST[0] * kk, CANE_ST[1] * kk * 0.95, CANE_ST[2] * kk, 1, q[0], q[1], q[2], q[3], KIND.OTHER);
  }
}
const FENCE_W = [0.72, 0.71, 0.66], FENCE_SH = [0.5, 0.5, 0.48];
function* fields(ctx, out, W, dLo, dHi) {
  if (dLo > FD0 || dHi < FD1) return;
  const x0 = ctx.x0, L = ctx.length, thin = 1 / Math.min(1, Math.sqrt(out.density || 1));
  for (const { i } of cellsAround(ctx, FLD, 0)) {
    const f = fieldOf(W, i);
    if (!f) continue;
    const st = pen(out, STILL, false), fl = pen(out, FLASH, false), sw = pen(out, SWAY, false);
    const clear = (wx, d, m) => { for (const t of f.oaks) if (Math.abs(t.wx - wx) < m && Math.abs(t.d - d) < m) return false; return true; };
    if (f.type === 'cane') {
      const nRows = Math.floor((f.x1 - f.x0) / CROW);
      const isCut = (k) => { const w = f.x0 + (k + 0.5) * CROW; return w >= f.c0 && w < f.c1; };
      for (let k = 0; k < nRows; k++) {
        const rwx = f.x0 + (k + 0.5) * CROW, x = rwx - x0;
        if (x < -1.5 || x > L + 1.5) continue;
        const r = makeRng(hashInts(f.seed, k)), y0 = heightAt(W, rwx, FD0 + 10);
        if (isCut(k)) {
          // stubble: a pale ragged line down the row
          for (let d = FD0 + 1.5; d < FD1 - 2; d += 2.6 + 0.03 * d) {
            const kk = 0.8 + 0.35 * r();
            put(st, x + (r() - 0.5) * 0.2, y0 + 0.24, -(d + r()), 0.2, 0.1, 1.2 + 0.015 * d, STRAW[0] * kk, STRAW[1] * kk, STRAW[2] * kk, 1, 0, 0, 0, 1, KIND.GROUND);
          }
          if (out.due()) yield;
          continue;
        }
        const edge = k === 0 || k === nRows - 1 || isCut(k - 1) || isCut(k + 1);
        let n = 0;
        for (let d = FD0 + 1 + 0.5 * r(); d < FD1 - 2; n++) {
          const full = n < 6 || (edge && d < 62);
          if (clear(rwx, d, 7)) canePlant(sw, x + (r() - 0.5) * 0.45, y0, d, r, full, PXM / d);
          d += (full ? 0.9 : edge ? 1.6 : 2.4 + 0.04 * d) * thin;
          if (out.due()) yield;
        }
      }
      if (f.c1 > f.c0) {
        const atStart = f.c0 < f.x0, bx = atStart ? f.c1 - 9 : f.c0 + 9, x = bx - x0;
        if (x > -14 && x < L + 14) tractor(st, fl, x, heightAt(W, bx, 44), 44, atStart ? 1 : -1, makeRng(hashInts(f.seed, 991)));
      }
    } else {
      // the pasture's white board fence: along the road, down both sides, along the back
      const fd0 = FD0 + 0.5, fd1 = FD1 - 4, SP = 3.5, y0 = heightAt(W, (f.x0 + f.x1) / 2, fd0);
      const span = (ax, ad, bx, bd, rails) => {
        const d = (ad + bd) / 2, px = PXM / d, rr = Math.max(0.05, 0.75 / px), far = d > 60;
        if (bx < -1 || ax > L + 1) return;
        bar(st, [ax, y0 - 0.1, -ad], [ax, y0 + 1.45, -ad], rr * 1.3, FENCE_SH, 2, KIND.FENCE);
        for (let j = 0; j < rails; j++) { const yy = y0 + (rails === 1 ? 1.2 : 0.5 + 0.4 * j); bar(st, [ax, yy, -ad], [bx, yy, -bd], rr, far ? FENCE_SH : FENCE_W, 1, KIND.FENCE); }
      };
      const nx = Math.round((f.x1 - f.x0) / SP), sx = (f.x1 - f.x0) / nx;
      for (let k = 0; k < nx; k++) {
        const ax = f.x0 + k * sx - x0;
        span(ax, fd0, ax + sx, fd0, 3);
        span(ax, fd1, ax + sx, fd1, 1);
        if (out.due()) yield;
      }
      for (const ex of [f.x0, f.x1]) for (let d = fd0; d < fd1 - 1; d += SP) { span(ex - x0, d, ex - x0, Math.min(fd1, d + SP), d < 60 ? 3 : 2); if (out.due()) yield; }
      const r = makeRng(hashInts(f.seed, 5)), nc = 9 + Math.floor(r() * 5);
      for (let k = 0; k < nc; k++) {
        const wx = f.x0 + 6 + (f.x1 - f.x0 - 12) * r(), d = fd0 + 5 + (fd1 - fd0 - 12) * Math.pow(r(), 2.2), kind = Math.floor(r() * 3), calf = r() < 0.18;
        const dir = r() < 0.5 ? 1 : -1, graze = r() < 0.6, x = wx - x0;
        if (!clear(wx, d, 5) || x < -4 || x > L + 4) { r(); r(); r(); continue; }
        const y = heightAt(W, wx, d);
        cow(fl, x, y, d, calf ? 1.05 : 1.75, kind, dir, graze && !calf, r);
        if (r() < 0.4) wader(fl, x + dir * (2.6 + 2 * r()), y, d - 0.6, 'egret', r, 1.05);
        if (out.due()) yield;
      }
      if (out.due()) yield;
    }
  }
}
function* levee(ctx, out, W, s, dLo, dHi, night) {
  const rng = makeRng(s.seed), x0 = ctx.x0;
  const f = pen(out, FLASH, false);
  // cattle grazing the levee's face (1.8 times life size)
  if (dLo <= 125 && dHi > 125) {
    for (let k = 0; k < 7; k++) {
      const wx = s.wx + (rng() - 0.5) * 300, d = 120 + 14 * rng(), y = heightAt(W, wx, d), x = wx - x0;
      cow(f, x, y, d, 2.1, Math.floor(rng() * 3), rng() < 0.5 ? 1 : -1, rng() < 0.55, rng);
    }
  }
  // a ship on the river behind, its upper works over the levee
  if (s.ship && dLo <= 420 && dHi > 420) yield* freighter(ctx, out, s.wx + (rng() - 0.5) * 200, 420, rng, lightsOn(ctx));
}
function* freighter(ctx, out, wx, d, rng, night) {
  const o = pen(out, STILL, false), x = wx - ctx.x0, s0 = Math.max(0.3, 0.005 * d) * dkOf(out);
  const L = 160, hullC = [0.42, 0.14, 0.1];
  yield* panel(o, [x - L / 2, LV, -(d - 12)], [1, 0, 0], [0, 1, 0], L, 9, s0 * 1.5, (a, b) => (b > 0.85 ? [0.7, 0.7, 0.68] : hullC), KIND.BUILDING, 0.1);
  // the accommodation block aft, its bridge wings, the funnel; cranes forward
  yield* box(o, x - L / 2 + 18, LV + 9, d, 14, 18, 14, 0, [0.76, 0.75, 0.72], [0.7, 0.7, 0.68], { s: s0, rh: 0, noRoof: true, night, salt: 5, win: (a, b, fc, len) => ((b * 14) % 2.8 > 1.6 && (a * len) % 2 > 0.7 ? 1 : 0) });
  put(o, x - L / 2 + 16, LV + 27, -d, 2.2, 3.5, 2.2, 0.12, 0.12, 0.13, 1, 0, 0, 0, 1, KIND.BUILDING);
  for (let k = 0; k < 3; k++) { const cx = x - L / 2 + 50 + k * 35; bar(o, [cx, LV + 9, -d], [cx, LV + 24, -d], 0.6, [0.7, 0.6, 0.2], 3); bar(o, [cx, LV + 23, -d], [cx + 16, LV + 14, -d], 0.4, [0.7, 0.6, 0.2], 4); }
  if (night) for (const lx of [-L / 2 + 6, L / 2 - 4, -L / 2 + 25]) lampAt(o, x + lx, LV + 24, -(d - 9), 0.6, [1, 0.9, 0.7]);
}
function* hiSites(ctx, out, W, dLo, dHi, night) {
  for (const { i } of cellsAround(ctx, HCELL, 220)) {
    const s = hiSiteOf(W, i);
    if (!s) continue;
    if (s.type === 'alley') yield* oakAlley(ctx, out, W, s, dLo, dHi, night);
    else if (s.type === 'town') yield* townEdge(ctx, out, W, s, dLo, dHi, night);
    else if (s.type === 'cemetery') yield* cemetery(ctx, out, W, s, dLo, dHi, night);
    else yield* levee(ctx, out, W, s, dLo, dHi, night);
  }
}

// ---------------------------------------------------------------------------------------------
// THE RIVER. Its set piece, seen rarely (one RIVER section in two or so): a paddle steamer 250 to
// 560 m out, white, three tiered decks with railings, twin tall black stacks with gilded crowns, a
// red stern wheel turning (MOVE.SPIN, through kit blade()), flags, a little smoke, and at dusk and
// night strings of deck lights along each deck that chase at the music's tempo; all of it mirrored
// in the water. And the river's working boats: towboats pushing strings of barges, channel buoys.
// ---------------------------------------------------------------------------------------------
const STCELL = SECLEN, TOWCELL = 700;
function steamerOf(W, i) {
  return cache(W, 80, i, () => {
    const r = makeRng(hashInts(W.ws, 401, i));
    const wx = (i + 0.3 + 0.4 * r()) * STCELL;
    const x = xAt(W, wx, XH2);
    if (x.w[SECT.RIVER] < 0.9 || r() > 0.45) return null;
    const near = r() < 0.4;
    return { wx, d: near ? 250 + 35 * r() : 320 + 240 * r(), dir: r() < 0.5 ? 1 : -1, seed: hashInts(W.ws, 402, i) };
  });
}
function* steamer(ctx, out, s, night) {
  const rng = makeRng(s.seed), x = s.wx - ctx.x0, d = s.d, px = PXM / d;
  const o = pen(out, STILL, true), s0 = Math.max(0.3, 0.0048 * d) * dkOf(out);
  const L = 78, B = 16, dir = s.dir;
  const W1 = [0.78, 0.77, 0.74];
  // the hull, low and white with a red band at the water
  yield* box(o, x, LV - 0.4, d, L, B, 3, 0, W1, W1, { s: s0, noRoof: true, rng, win: (a, b) => (b < 0.3 ? 3 : 0), trim: [0.5, 0.1, 0.08] });
  yield* panel(o, [x - L / 2, LV + 2.6, -(d - B / 2)], [1, 0, 0], [0, 0, -1], L, B, s0 * 1.3, () => [0.5, 0.46, 0.4], KIND.BUILDING, 0.2);
  // three decks of cabins, each shorter, with galleries and railings
  const decks = [[0.86, 0.78, 3.6], [0.68, 0.62, 3.3], [0.3, 0.4, 3]];
  let y = LV + 2.6;
  const lightRows = [];
  for (let k = 0; k < decks.length; k++) {
    const [fl, fb, h] = decks[k], w = L * fl, dep = B * fb, cx = x - dir * (k === 2 ? L * 0.16 : 0);
    yield* box(o, cx, y, d, w, dep, h, 0, W1, [0.66, 0.64, 0.6], { s: s0, rh: 0.15, ov: 1.2, rng, night, salt: s.seed + k,
      win: (a, b, f, len) => ((f === 0 || f === 3) && b > 0.3 && b < 0.75 && (a * len) % 2.4 > 0.8 && (a * len) % 2.4 < 1.8 ? 1 : 0) });
    const fz = -(d - dep / 2 - 1.1);
    bar(o, [cx - w / 2, y + h + 0.9, fz], [cx + w / 2, y + h + 0.9, fz], Math.max(0.06, 0.6 / px), W1, Math.ceil(w / 3));
    for (let lx = -w / 2; lx <= w / 2; lx += 3) bar(o, [cx + lx, y, fz], [cx + lx, y + h, fz], Math.max(0.06, 0.5 / px), W1, 2);
    lightRows.push([cx - w / 2, cx + w / 2, y + h + 0.2, fz + 0.1]);
    y += h + 0.25;
    if (out.due()) yield;
  }
  // the pilot house on top, toward the bow
  const bow = x + dir * L * 0.32;
  yield* box(o, bow, y, d, 4.2, 4.2, 2.6, 0, W1, [0.6, 0.6, 0.58], { s: s0, rh: 1.2, rng, night, salt: 3, win: (a, b) => (b > 0.4 && b < 0.85 ? 1 : 0) });
  // the twin stacks with their crowns
  for (const sz of [-3.2, 3.2]) {
    const sx = x + dir * (L * 0.24 + sz * 0.5), top = y + 15;
    bar(o, [sx, LV + 9, -(d + sz)], [sx, top, -(d + sz)], 0.95, [0.07, 0.07, 0.08], 6);
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; put(o, sx + Math.cos(a) * 1, top + 0.6, -(d + sz) + Math.sin(a) * 0.6, 0.35, 0.6, 0.2, 0.62, 0.5, 0.2, 1, 0, 0, 0, 1, KIND.BUILDING); }
    if (!night || rng() < 0.5) for (let k = 0; k < 4; k++) out(sx - dir * k * 3, top + 2 + k * 1.6, -(d + sz), 1.5 + k, 1.2 + k * 0.6, 1.5 + k, 0.5, 0.5, 0.52, 0.35 - k * 0.06, 0, 0, 0, 1, KIND.OTHER, VAPOUR);
  }
  // flags on the jack staff and the stern staff
  for (const fx of [x + dir * L * 0.5, x - dir * L * 0.42]) {
    bar(o, [fx, LV + 2.6, -d], [fx, LV + 9, -d], 0.08, [0.3, 0.3, 0.3], 3);
    put(o, fx - dir * 1, LV + 8.4, -d, 1, 0.6, 0.04, 0.62, 0.1, 0.1, 1, 0, 0, 0, 1, KIND.OTHER, FLAG);
    put(o, fx - dir * 1, LV + 7.6, -d, 1, 0.3, 0.04, 0.2, 0.24, 0.5, 1, 0, 0, 0, 1, KIND.OTHER, FLAG);
  }
  // the stern wheel: red buckets on spokes, turning
  const hx = x - dir * (L / 2 + 4.5), hy = LV + 4, hz = -d - B * 0.1;
  for (let k = 0; k < 12; k++) blade(out, hx, hy, hz, 5, (k / 12) * Math.PI * 2, 0.5, 0.75, [0.62, 0.1, 0.07], 3, KIND.OTHER, MOVE.SPIN);
  put(o, hx, hy, hz + 0.5, 0.6, 0.6, 0.4, 0.2, 0.06, 0.05, 1, 0, 0, 0, 1, KIND.OTHER);
  // the deck lights: strings of bulbs along each deck (dusk and night), chasing
  if (night) {
    const lp = pen(out, CHASE, true);
    for (const [a, b, ly, lz] of lightRows) for (let lx = a; lx <= b; lx += 2) put(lp, lx, ly, lz, 0.16, 0.16, 0.16, 1, 0.86, 0.56, 1, 0, 0, 0, 1, KIND.LIGHT, CHASE);
  }
}
function towOf(W, i) {
  return cache(W, 81, i, () => {
    const r = makeRng(hashInts(W.ws, 411, i));
    const wx = (i + r()) * TOWCELL, x = xAt(W, wx, XH2);
    if (x.w[SECT.RIVER] < 0.8 || r() > 0.55) return null;
    return { wx, d: Math.min(x.shore - 150, 300 + 600 * r()), dir: r() < 0.5 ? 1 : -1, nb: 2 + Math.floor(r() * 3), rows: 1 + (r() < 0.6 ? 1 : 0), seed: hashInts(W.ws, 412, i) };
  });
}
const BARGE = [[0.24, 0.13, 0.08], [0.16, 0.16, 0.17], [0.32, 0.2, 0.12]];
function* tow(ctx, out, s, night) {
  const rng = makeRng(s.seed), x = s.wx - ctx.x0, d = s.d, dir = s.dir;
  const o = pen(out, STILL, true), s0 = Math.max(0.35, 0.005 * d) * dkOf(out);
  const BL = 60, BB = 11;
  // the barges, a string of nb end to end (two abreast now and then), the towboat pushing them
  for (let r = 0; r < s.rows; r++) for (let k = 0; k < s.nb; k++) {
    const bx = x + dir * (k * BL + BL / 2), bd = d + r * BB, c = BARGE[Math.floor(rng() * 3)];
    yield* box(o, bx, LV - 0.3, bd, BL - 0.5, BB - 0.4, 1.9, 0, c, c, { s: s0, rh: 0.6, rng, roofFn: (a, b, t) => mul3(c, t * 1.1) });
  }
  const tx = x - dir * 10, tw = [0.76, 0.75, 0.72];
  yield* box(o, tx, LV - 0.3, d + (s.rows - 1) * BB / 2, 22, 12, 2.4, 0, [0.12, 0.12, 0.13], [0.3, 0.3, 0.3], { s: s0, noRoof: true, rng });
  yield* box(o, tx - dir * 2, LV + 2.1, d + (s.rows - 1) * BB / 2, 13, 9, 2.6, 0, tw, [0.5, 0.12, 0.1], { s: s0, rh: 0.2, rng, night, salt: 4, win: (a, b, f, len) => (b > 0.35 && b < 0.75 && (a * len) % 2.5 > 1 ? 1 : 0) });
  yield* box(o, tx - dir * 2, LV + 4.9, d + (s.rows - 1) * BB / 2, 9, 7, 2.6, 0, tw, [0.5, 0.12, 0.1], { s: s0, rh: 0.2, rng, night, salt: 5, win: (a, b) => (b > 0.35 && b < 0.8 ? 1 : 0) });
  yield* box(o, tx - dir * 1, LV + 7.7, d + (s.rows - 1) * BB / 2, 5, 5, 2.4, 0, tw, [0.5, 0.12, 0.1], { s: s0, rh: 0.3, rng, night, salt: 6, win: (a, b) => (b > 0.4 ? 1 : 0) });
  for (const sz of [-2, 2]) bar(o, [tx - dir * 6, LV + 4.9, -(d + sz)], [tx - dir * 6, LV + 9.5, -(d + sz)], 0.4, [0.1, 0.1, 0.1], 3);
  if (night) { lampAt(o, x + dir * s.nb * BL, LV + 2.4, -(d - BB / 2), 0.3, [1, 0.2, 0.15]); lampAt(o, x + dir * s.nb * BL, LV + 2.4, -(d + BB / 2), 0.3, [0.3, 1, 0.4]); lampAt(o, tx, LV + 11, -d, 0.3, [1, 0.9, 0.7]); }
}
// An out that lifts everything by dy (the steamer in the sky).
function liftOut(out, dy) {
  const m = (x, y, z, sx, sy, sz, r, g, b, o, qx, qy, qz, qw, kind, mv) => out(x, y + dy, z, sx, sy, sz, r, g, b, o, qx, qy, qz, qw, kind === KIND.LIGHT ? kind : KIND.SURREAL, mv);
  m.due = out.due; m.left = out.left; m.density = out.density; m.ctx = out.ctx;
  Object.defineProperty(m, 'n', { get: () => out.n });
  Object.defineProperty(m, 'limit', { get: () => out.limit, set: (v) => { out.limit = v; } });
  return m;
}
function* riverBoats(ctx, out, W, dLo, dHi, night) {
  // the dreamlike level's logic dial: now and then, anywhere, the steamer sails the sky
  const lg = (ctx.dials && ctx.dials.logic) || 0;
  if (lg > 0 && dLo >= 300) {
    for (const { i } of cellsAround(ctx, STCELL, 140)) {
      const r = makeRng(hashInts(W.ws, 431, i));
      if (r() > 0.7 * lg) continue;
      const s = { wx: (i + 0.5) * STCELL, d: 500 + 500 * r(), dir: r() < 0.5 ? 1 : -1, seed: hashInts(W.ws, 432, i) };
      yield* steamer(ctx, liftOut(out, 45 + 40 * r()), s, night);
    }
  }
  for (const { i } of cellsAround(ctx, STCELL, 140)) {
    const s = steamerOf(W, i);
    if (s && s.d >= dLo && s.d < dHi) yield* steamer(ctx, out, s, night);
  }
  for (const { i } of cellsAround(ctx, TOWCELL, 320)) {
    const s = towOf(W, i);
    if (s && s.d >= dLo && s.d < dHi) yield* tow(ctx, out, s, night);
  }
}

// ---------------------------------------------------------------------------------------------
// LIFE, at twice life size and in the open, so it reads from the train; animals brighten on the
// beat (FLASH) and never swell; each is mirrored in the water.
//   waders    great egrets (white on black water), great blue herons, white ibis, roseate
//             spoonbills (pink), standing in the shallows; an anhinga drying its wings on a snag;
//             brown pelicans on pilings
//   gators    an alligator hauled out on a mud bank or a log, long, low and dark with a ridged back;
//             or only its eyes and snout above the water, a V of ripple behind
//   bank      a raccoon at the water's edge, deer at the forest's edge
//   fliers    egrets and herons crossing low over the water (FLIGHT.STEADY, within 84 m)
// ---------------------------------------------------------------------------------------------
const LIFECELL = 52;
const BIRD = {
  egret: { body: [0.8, 0.8, 0.77], neck: [0.79, 0.79, 0.76], bill: [0.78, 0.66, 0.12], leg: [0.1, 0.1, 0.1], h: 1, neckK: 1.2 },
  heron: { body: [0.42, 0.47, 0.54], neck: [0.6, 0.58, 0.56], bill: [0.7, 0.6, 0.2], leg: [0.3, 0.28, 0.22], h: 1.15, neckK: 1.1 },
  ibis: { body: [0.78, 0.78, 0.76], neck: [0.78, 0.78, 0.76], bill: [0.72, 0.26, 0.14], leg: [0.7, 0.3, 0.2], h: 0.65, neckK: 0.7 },
  spoonbill: { body: [0.8, 0.5, 0.56], neck: [0.78, 0.72, 0.7], bill: [0.5, 0.48, 0.4], leg: [0.7, 0.3, 0.32], h: 0.8, neckK: 0.8 },
};
function wader(o, x, y0, d, type, rng, K = 2) {
  const b = BIRD[type], H = b.h * K, dir = rng() < 0.5 ? 1 : -1, z = -d;
  const leg = 0.55 * H, by = y0 + leg + 0.18 * H;
  for (const lx of [-0.06, 0.06]) put(o, x + lx * K, y0 + leg * 0.5, z, 0.02 * K, leg * 0.5, 0.02 * K, b.leg[0], b.leg[1], b.leg[2], 1, 0, 0, 0, 1, KIND.OTHER);
  // the body: a slim spindle, the breast forward and the tail tapering back and down (it was one
  // soft ball 1.3 m long at a sigma of 0.32 H, wider than the bird was tall)
  const qb = quatXTo(dir, -0.25, 0);
  put(o, x + dir * 0.06 * H, by + 0.01 * H, z, 0.17 * H, 0.085 * H, 0.08 * H, b.body[0], b.body[1], b.body[2], 1, qb[0], qb[1], qb[2], qb[3], KIND.OTHER);
  put(o, x - dir * 0.15 * H, by - 0.04 * H, z, 0.12 * H, 0.05 * H, 0.05 * H, b.body[0] * 0.9, b.body[1] * 0.9, b.body[2] * 0.9, 1, qb[0], qb[1], qb[2], qb[3], KIND.OTHER);
  // the neck: up from the breast in an S, the head, the bill
  const nk = b.neckK * H, nx = x + dir * 0.22 * H;
  const q1 = quatXTo(dir * 0.35, 1, 0), q2 = quatXTo(-dir * 0.2, 1, 0);
  put(o, nx, by + 0.18 * nk, z, 0.16 * nk, 0.05 * H, 0.05 * H, b.neck[0], b.neck[1], b.neck[2], 1, q1[0], q1[1], q1[2], q1[3], KIND.OTHER);
  put(o, nx + dir * 0.06 * nk, by + 0.42 * nk, z, 0.14 * nk, 0.045 * H, 0.045 * H, b.neck[0], b.neck[1], b.neck[2], 1, q2[0], q2[1], q2[2], q2[3], KIND.OTHER);
  const hx = nx + dir * 0.04 * nk, hy = by + 0.58 * nk;
  put(o, hx, hy, z, 0.07 * H, 0.06 * H, 0.06 * H, b.neck[0], b.neck[1], b.neck[2], 1, 0, 0, 0, 1, KIND.OTHER);
  const ql = quatXTo(dir, type === 'ibis' ? -0.5 : -0.15, 0);
  put(o, hx + dir * 0.17 * H, hy - (type === 'ibis' ? 0.06 * H : 0.02 * H), z, 0.13 * H, 0.018 * H, 0.018 * H, b.bill[0], b.bill[1], b.bill[2], 1, ql[0], ql[1], ql[2], ql[3], KIND.OTHER);
  if (type === 'spoonbill') put(o, hx + dir * 0.3 * H, hy - 0.04 * H, z, 0.035 * H, 0.03 * H, 0.03 * H, b.bill[0], b.bill[1], b.bill[2], 1, 0, 0, 0, 1, KIND.OTHER);
  if (type === 'heron') put(o, hx - dir * 0.08 * H, hy + 0.02 * H, z, 0.08 * H, 0.015 * H, 0.015 * H, 0.08, 0.08, 0.1, 1, 0, 0, 0, 1, KIND.OTHER);
}
// An anhinga on a dead snag, wings held open to dry.
function anhinga(o, x, y0, d, rng, K = 2) {
  const z = -d, c = [0.07, 0.07, 0.07], wc = [0.16, 0.15, 0.13];
  bar(o, [x, LV - 0.3, z], [x, y0, z], 0.12, [0.3, 0.28, 0.25], 3, KIND.OTHER);
  bar(o, [x, y0 - 0.6, z], [x + 1.2, y0 + 0.5, z], 0.06, [0.3, 0.28, 0.25], 2, KIND.OTHER);
  put(o, x, y0 + 0.35 * K, z, 0.1 * K, 0.28 * K, 0.08 * K, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER);
  // each wing held out: a broad arm and a narrower hand drooping a little (one round paddle each, before)
  for (const sg of [-1, 1]) {
    const q = quatXTo(sg, 0.45, 0), qh = quatXTo(sg, -0.1, 0);
    put(o, x + sg * 0.28 * K, y0 + 0.5 * K, z, 0.2 * K, 0.1 * K, 0.03 * K, wc[0], wc[1], wc[2], 1, q[0], q[1], q[2], q[3], KIND.OTHER);
    put(o, x + sg * 0.62 * K, y0 + 0.6 * K, z, 0.18 * K, 0.06 * K, 0.03 * K, wc[0] * 0.7, wc[1] * 0.7, wc[2] * 0.7, 1, qh[0], qh[1], qh[2], qh[3], KIND.OTHER);
  }
  put(o, x + 0.06 * K, y0 + 0.78 * K, z, 0.03 * K, 0.16 * K, 0.03 * K, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER);
}
// A brown pelican at rest on a piling: a heavy grey-brown body leaning back to the tail, the pale
// neck up in a short S, the white head and the long bill laid down along the breast. (It was one
// ball 1.4 m long with a pale post on it.)
function pelican(o, x, y0, d, rng, K = 2) {
  const z = -d, dir = rng() < 0.5 ? 1 : -1, b = [0.4, 0.36, 0.3], hd = [0.78, 0.76, 0.66], nk = [0.42, 0.3, 0.2];
  const qb = quatXTo(dir, 0.3, 0), qt = quatXTo(dir, 0.15, 0);
  put(o, x, y0 + 0.22 * K, z, 0.24 * K, 0.12 * K, 0.12 * K, b[0], b[1], b[2], 1, qb[0], qb[1], qb[2], qb[3], KIND.OTHER);
  put(o, x - dir * 0.28 * K, y0 + 0.14 * K, z, 0.12 * K, 0.05 * K, 0.06 * K, b[0] * 0.7, b[1] * 0.7, b[2] * 0.7, 1, qt[0], qt[1], qt[2], qt[3], KIND.OTHER);   // the dark tail and wing tips
  const qn = quatXTo(dir * 0.25, 1, 0);
  put(o, x + dir * 0.16 * K, y0 + 0.42 * K, z, 0.13 * K, 0.045 * K, 0.045 * K, nk[0], nk[1], nk[2], 1, qn[0], qn[1], qn[2], qn[3], KIND.OTHER);   // the neck
  put(o, x + dir * 0.2 * K, y0 + 0.56 * K, z, 0.065 * K, 0.05 * K, 0.05 * K, hd[0], hd[1], hd[2], 1, 0, 0, 0, 1, KIND.OTHER);
  const q = quatXTo(dir, -1.4, 0);
  put(o, x + dir * 0.28 * K, y0 + 0.42 * K, z + 0.02, 0.16 * K, 0.03 * K, 0.03 * K, 0.6, 0.5, 0.3, 1, q[0], q[1], q[2], q[3], KIND.OTHER);
}
// An alligator, K times life size (2 at level 0; a dragon on the dreamlike level).
const GATOR = [0.11, 0.12, 0.08], GATOR_BELLY = [0.3, 0.28, 0.2];
function gator(o, x, y0, d, rng, K = 2, inWater = false) {
  const dir = rng() < 0.5 ? 1 : -1, z = -d, L = 3.4 * K, yaw = (rng() - 0.5) * 0.8;
  const ca = Math.cos(yaw) * dir, sa = Math.sin(yaw);
  if (inWater) {
    // eyes and snout at the surface, a V of ripple behind
    const hx = x, hy = LV + 0.04 * K;
    put(o, hx, hy, z, 0.28 * K, 0.035 * K, 0.1 * K, GATOR[0], GATOR[1], GATOR[2], 1, 0, 0, 0, 1, KIND.OTHER);
    for (const sg of [-1, 1]) put(o, hx - ca * 0.12 * K, hy + 0.04 * K, z + sg * 0.05 * K, 0.04 * K, 0.035 * K, 0.035 * K, GATOR[0], GATOR[1], GATOR[2], 1, 0, 0, 0, 1, KIND.OTHER);
    put(o, hx + ca * 0.3 * K, hy, z, 0.06 * K, 0.03 * K, 0.06 * K, GATOR[0], GATOR[1], GATOR[2], 1, 0, 0, 0, 1, KIND.OTHER);
    for (const sg of [-1, 1]) for (let k = 1; k < 5; k++) put(o, hx - ca * k * 0.5 * K, LV + 0.01, z + sg * k * 0.18 * K, 0.3 * K, 0.01, 0.04 * K, 0.34, 0.36, 0.38, 0.5 - k * 0.08, 0, 0, 0, 1, KIND.OTHER);
    return;
  }
  const n = 9;
  for (let k = 0; k < n; k++) {
    const t = k / (n - 1), u = (t - 0.4) * L;
    const w = t < 0.15 ? 0.12 + t : t < 0.55 ? 0.3 : 0.3 * (1 - (t - 0.55) / 0.5) + 0.04;
    const px = x + ca * u, pd = d - sa * u * dir;
    const q = quatXTo(ca, 0, sa * dir);
    put(o, px, y0 + w * 0.5 * K, -pd, L / n * 0.75, w * 0.45 * K, w * K, GATOR[0], GATOR[1], GATOR[2], 1, q[0], q[1], q[2], q[3], KIND.OTHER);
    // the ridges down its back
    if (t > 0.2 && t < 0.95) put(o, px, y0 + w * 0.95 * K, -pd, L / n * 0.3, 0.035 * K, 0.04 * K, 0.07, 0.08, 0.05, 1, 0, 0, 0, 1, KIND.OTHER);
    if (t < 0.12) put(o, px, y0 + 0.05 * K, -(pd - 0.05), L / n * 0.6, 0.03 * K, w * 0.6 * K, GATOR_BELLY[0], GATOR_BELLY[1], GATOR_BELLY[2], 1, q[0], q[1], q[2], q[3], KIND.OTHER);
  }
  // legs splayed
  for (const t of [0.25, 0.55]) for (const sg of [-1, 1]) put(o, x + ca * (t - 0.4) * L, y0 + 0.06 * K, -(d - sa * (t - 0.4) * L * dir + sg * 0.42 * K), 0.12 * K, 0.06 * K, 0.1 * K, GATOR[0], GATOR[1], GATOR[2], 1, 0, 0, 0, 1, KIND.OTHER);
}
function deer(o, x, y0, d, rng, K = 1.8) {
  const z = -d, dir = rng() < 0.5 ? 1 : -1, c = [0.46, 0.32, 0.2];
  put(o, x, y0 + 0.95 * K, z, 0.55 * K, 0.24 * K, 0.2 * K, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER);
  const q = quatXTo(dir * 0.5, 1, 0);
  put(o, x + dir * 0.55 * K, y0 + 1.3 * K, z, 0.28 * K, 0.08 * K, 0.08 * K, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], KIND.OTHER);
  put(o, x + dir * 0.72 * K, y0 + 1.55 * K, z, 0.14 * K, 0.08 * K, 0.07 * K, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER);
  put(o, x - dir * 0.55 * K, y0 + 1.05 * K, z, 0.06 * K, 0.1 * K, 0.05 * K, 0.78, 0.76, 0.72, 1, 0, 0, 0, 1, KIND.OTHER);   // the white tail
  for (const lx of [-0.4, 0.4]) put(o, x + lx * K, y0 + 0.4 * K, z, 0.05 * K, 0.4 * K, 0.05 * K, c[0] * 0.8, c[1] * 0.8, c[2] * 0.8, 1, 0, 0, 0, 1, KIND.OTHER);
}
function raccoon(o, x, y0, d, rng, K = 2) {
  const z = -d, c = [0.36, 0.34, 0.32];
  put(o, x, y0 + 0.2 * K, z, 0.3 * K, 0.17 * K, 0.15 * K, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER);
  put(o, x + 0.3 * K, y0 + 0.28 * K, z, 0.1 * K, 0.09 * K, 0.09 * K, 0.6, 0.58, 0.55, 1, 0, 0, 0, 1, KIND.OTHER);
  put(o, x + 0.32 * K, y0 + 0.29 * K, z - 0.01, 0.07 * K, 0.025 * K, 0.08 * K, 0.06, 0.06, 0.06, 1, 0, 0, 0, 1, KIND.OTHER);
  for (let k = 0; k < 4; k++) put(o, x - (0.32 + k * 0.08) * K, y0 + 0.18 * K, z, 0.05 * K, 0.06 * K, 0.06 * K, k & 1 ? 0.1 : 0.5, k & 1 ? 0.1 : 0.48, k & 1 ? 0.1 : 0.45, 1, 0, 0, 0, 1, KIND.OTHER);
}
const XL = { shore: 0, w: [0, 0, 0, 0], t: 0 };
function lifeOf(W, i) {
  return cache(W, 90, i, () => {
    const r = makeRng(hashInts(W.ws, 501, i));
    const wx = (i + r()) * LIFECELL, x = xAt(W, wx, XL);
    if (x.w[SECT.HIGH] > 0.5) return r() < 0.15 ? { wx, d: 60 + 140 * r(), type: 'deer', n: 1 + Math.floor(r() * 3), seed: hashInts(W.ws, 502, i) } : null;
    if (r() > 0.6) return null;
    const u = r();
    const type = u < 0.3 ? 'egret' : u < 0.45 ? 'heron' : u < 0.55 ? 'ibis' : u < 0.62 ? 'spoonbill' : u < 0.7 ? 'anhinga' : u < 0.82 ? 'gator' : u < 0.88 ? 'gatorBank' : u < 0.93 ? 'raccoon' : 'deerBank';
    const bank = type === 'gatorBank' || type === 'raccoon' || type === 'deerBank';
    const d = bank ? x.shore + 1 : Math.min(x.shore - 6, 35 + Math.pow(r(), 1.3) * 170);
    if (d < 30) return null;
    return { wx, d, type, n: type === 'ibis' || type === 'spoonbill' ? 3 + Math.floor(r() * 5) : type === 'egret' ? 1 + Math.floor(r() * 3) : 1, seed: hashInts(W.ws, 502, i) };
  });
}
// (the dreamlike level's scale dial makes the alligators dragons, up to six times life size)
function* life(ctx, out, W, dLo, dHi, sc = 0) {
  const K = 2 * (1 + 0.3 * sc), KG = 2 * (1 + 2.5 * sc);
  const f = pen(out, FLASH, true), fl = pen(out, FLASH, false);
  for (const { i } of cellsAround(ctx, LIFECELL, 10)) {
    const a = lifeOf(W, i);
    if (!a || a.d < dLo || a.d >= dHi) continue;
    const rng = makeRng(a.seed), x = a.wx - ctx.x0;
    for (let k = 0; k < a.n; k++) {
      const ox = k ? (rng() - 0.5) * 9 : 0, od = k ? (rng() - 0.5) * 4 : 0;
      const d = a.d + od, wx = a.wx + ox;
      switch (a.type) {
        case 'egret': case 'heron': case 'ibis': case 'spoonbill': wader(f, x + ox, LV - 0.15, d, a.type, rng, K); break;
        case 'anhinga': anhinga(f, x, LV + 2.2, d, rng, K); break;
        case 'gator': gator(f, x, LV, d, rng, KG, true); break;
        case 'gatorBank': gator(f, x, heightAt(W, wx, d) + 0.05, d, rng, KG); break;
        case 'raccoon': raccoon(f, x, heightAt(W, wx, d), d, rng, K); break;
        case 'deerBank': case 'deer': deer(a.type === 'deer' ? fl : f, x + ox, heightAt(W, wx, d), d, rng, K * 0.9); break;
      }
    }
    if (out.due()) yield;
  }
  // pelicans on the pilings of the far patches (one in three groups)
}
// Egrets and herons on the wing, low over the water, within 84 m of the line (FLIGHT.STEADY).
function* fliers(ctx, out, W) {
  for (const { i } of cellsAround(ctx, 24 * 9, 30)) {
    const r = makeRng(hashInts(W.ws, 521, i));
    if (r() > 0.45) continue;
    const fc = flightCell((i + r()) * 24 * 9);
    const x = xAt(W, fc.wx, XL);
    if (x.w[SECT.HIGH] > 0.7 && r() < 0.6) continue;
    const heron = r() < 0.35, n = heron ? 1 : 1 + Math.floor(r() * 4);
    const d0 = 40 + 40 * r(), y0 = LV + 4 + 8 * r();
    for (let k = 0; k < n; k++) {
      const bx = fc.wx - ctx.x0 - fc.dir * k * 3.2, bd = Math.min(82, d0 + k * 2.2), by = y0 + k * 0.5, dr = fc.dir;
      flier(out, bx, by, -bd, dr, heron ? BAYOU_FLY.heron : BAYOU_FLY.egret, FLIGHT.STEADY);
    }
    if (out.due()) yield;
  }
}
// The fliers as drawn (twice life size and a little more). They were a body as long as the span
// (one splat 0.84 m sigma) under two broad round paddles; now flier() below: neck drawn back,
// legs trailing, broad bowed wings (the heron's with black flight feathers).
const BAYOU_FLY = {
  egret: { span: 4.0, len: 1.7, chord: 0.32, sweep: 0.12, fingers: 3, tail: 'short', pose: 'up', up: 0.55, neck: 'fold', legs: [0.12, 0.12, 0.1], body: [0.8, 0.8, 0.77], bill: [0.78, 0.66, 0.12], billL: 0.12, wing: [0.79, 0.79, 0.76], hand: [0.75, 0.75, 0.72], broad: 1 },
  heron: { span: 4.4, len: 1.85, chord: 0.34, sweep: 0.12, fingers: 3, tail: 'short', pose: 'up', up: 0.55, neck: 'fold', legs: [0.3, 0.28, 0.22], body: [0.42, 0.47, 0.54], head: [0.62, 0.6, 0.58], bill: [0.7, 0.6, 0.2], billL: 0.12, wing: [0.38, 0.42, 0.48], hand: [0.26, 0.28, 0.32], tip: [0.1, 0.1, 0.12], broad: 1 },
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

// ---------------------------------------------------------------------------------------------
// ON THE WATER: patches in world cells along the line, three to a cell at three ranges of distance
// (the trestle's foot to 40 m, 30 to 120 m, 100 to 280 m), and a skirt round every island:
//   pads      lily pads lying on the water, a white or yellow flower here and there
//   hyacinth  a mat of water hyacinth: glossy round leaves in clumps, lilac flower spikes
//   duckweed  a bright green skin on the still water, ragged at its edge
//   reeds     marsh grass and reeds in the shallows (they sway), a cattail or two
//   lotus     American lotus: round leaves held up over the water, pale yellow flowers
//   log       a drowned log, turtles in a row on it
//   pilings   the stumps of an old pier or an earlier trestle
// Pads, flowers, hyacinth and duckweed answer the beat in chorus groups (by colour and by place);
// reeds sway. Flat things lying on the water are seen at a graze: they are drawn only near, where
// they show, and drawn larger with distance.
// ---------------------------------------------------------------------------------------------
const PCELL = 31;
const PRANGE = [[8, 40], [30, 120], [100, 280], [9, 30]];
const XP = { shore: 0, w: [0, 0, 0, 0], t: 0 };
function patchOf(W, i, k) {
  return cache(W, 40 + k, i, () => {
    const r = makeRng(hashInts(W.ws, 120 + k, i));
    const wx = (i + r()) * PCELL;
    const x = xAt(W, wx, XP);
    const [lo, hi] = PRANGE[k];
    const d = lo + r() * (hi - lo);
    if (d > x.shore - 6) return null;
    const sw = x.w[SECT.SWAMP], bw = x.w[SECT.BAYOU], rw = x.w[SECT.RIVER];
    if (r() > (k === 0 || k === 3 ? 0.35 + 0.6 * sw + 0.6 * bw + 0.45 * rw : 0.25 + 0.45 * sw + 0.5 * bw + 0.15 * rw)) return null;
    const u = r();
    // (far out only what stands up off the water is worth drawing)
    let type;
    if (k === 2) type = u < 0.35 ? 'reeds' : u < 0.55 ? 'log' : u < 0.75 ? 'hyacinth' : u < 0.88 ? 'lotus' : 'pilings';
    else if (k !== 1 && u < 0.12) type = 'knees';
    else if (bw > 0.5) type = u < 0.3 ? 'duckweed' : u < 0.55 ? 'hyacinth' : u < 0.7 ? 'pads' : u < 0.82 ? 'reeds' : u < 0.92 ? 'log' : 'pilings';
    else type = u < 0.28 ? 'pads' : u < 0.45 ? 'hyacinth' : u < 0.56 ? 'duckweed' : u < 0.72 ? 'reeds' : u < 0.82 ? 'lotus' : u < 0.92 ? 'log' : 'pilings';
    const big = 1 + d / 90;
    const nearK = k === 0 || k === 3 ? 1.8 : 1;
    return { wx, d, type, rx: (2 + 6 * r()) * big * nearK, rd: (1.2 + 3 * r()) * Math.sqrt(big) * nearK, seed: hashInts(W.ws, 130 + k, i) };
  });
}
// The skirt round an island: a few patches at its edge.
function skirtOf(W, s, i) {
  return cache(W, 50 + s, i, () => {
    const cl = clumpOf(W, s, i);
    if (!cl || cl.type === 'lone') return [];
    const r = makeRng(hashInts(W.ws, 140 + s, i)), res = [];
    const n = 2 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      const a = Math.PI * (1.1 + 0.8 * r()), ux = Math.cos(a), uy = Math.sin(a);
      const d = cl.d + uy * (cl.rd + 3);
      const u = r();
      res.push({ wx: cl.wx + ux * (cl.rx + 2), d, type: u < 0.4 ? 'hyacinth' : u < 0.7 ? 'reeds' : u < 0.85 ? 'duckweed' : 'log', rx: 4 + 5 * r(), rd: 1.5 + 2 * r(), seed: hashInts(W.ws, 150 + s, i, k) });
    }
    return res;
  });
}
const PAD = [0.16, 0.3, 0.09], PAD2 = [0.24, 0.36, 0.12];
const HYA = [0.17, 0.34, 0.09], HYA_LIT = [0.32, 0.48, 0.14], HYA_FL = [0.6, 0.48, 0.78];
const DUCK = [0.32, 0.48, 0.07], DUCK2 = [0.4, 0.52, 0.1];
const REED = [0.36, 0.4, 0.17], REED2 = [0.5, 0.47, 0.24], CATTAIL = [0.3, 0.18, 0.1];
const LOTUS = [0.24, 0.38, 0.24], LOTUS_FL = [0.78, 0.74, 0.44];
const LOGC = [0.2, 0.17, 0.14], TURTLE = [0.13, 0.14, 0.09];
function* drawPatch(ctx, out, W, p, dLo, dHi) {
  const x0 = ctx.x0;
  if (p.wx + p.rx < x0 - 2 || p.wx - p.rx > x0 + ctx.length + 2) return;
  const rng = makeRng(p.seed);
  const big = 1 + p.d / 90;
  const inB = (d) => d >= dLo && d < dHi;
  const spot = () => { const a = rng() * 6.28, rr = Math.sqrt(rng()); return [p.wx - x0 + Math.cos(a) * p.rx * rr, p.d + Math.sin(a) * p.rd * rr]; };
  const gp = (wx, d) => (hashInts(W.ws, 171, Math.floor(wx / 5), Math.floor(d / 5)) & 1);
  switch (p.type) {
    case 'pads': {
      if (p.d > 70) return;
      const n = Math.round(clamp(p.rx * p.rd * 1.6 / (big * big), 8, 160));
      for (let k = 0; k < n; k++) {
        const [x, d] = spot();
        if (!inB(d)) continue;
        const r = (0.35 + 0.25 * rng()) * big, c = rng() < 0.5 ? PAD : PAD2, kk = 0.8 + 0.4 * rng();
        out(x, LV + 0.02, -d, r, 0.02, r * 0.85, c[0] * kk, c[1] * kk, c[2] * kk, 1, 0, 0, 0, 1, KIND.OTHER, chorus(gp(x0 + x, d)));
        if (rng() < 0.14) {
          const fl = rng() < 0.6 ? [0.78, 0.78, 0.72] : [0.78, 0.7, 0.22], fr = 0.14 * big;
          out(x, LV + 0.1, -d, fr, fr * 0.6, fr, fl[0], fl[1], fl[2], 1, 0, 0, 0, 1, KIND.OTHER, chorus(2));
        }
      }
      break;
    }
    case 'hyacinth': {
      const n = Math.round(clamp(p.rx * p.rd * 2.2 / (big * big), 8, 140));
      for (let k = 0; k < n; k++) {
        const [x, d] = spot();
        if (!inB(d)) continue;
        const r = (0.2 + 0.14 * rng()) * big, v = rng();
        const c = mix3(HYA, HYA_LIT, v), g = 3 + gp(x0 + x, d);
        out(x, LV + 0.1 + r * 0.7 * v, -d, r, r * 0.7, r, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER, chorus(g));
        if (rng() < 0.2) out(x, LV + 0.25 + r * 1.3, -d, r * 0.35, r * 0.7, r * 0.35, HYA_FL[0], HYA_FL[1], HYA_FL[2], 1, 0, 0, 0, 1, KIND.OTHER, chorus(5));
        if (out.due()) yield;
      }
      break;
    }
    case 'duckweed': {
      if (p.d > 90) return;
      const n = Math.round(clamp(p.rx * p.rd * 1.1 / (big * big), 8, 120));
      for (let k = 0; k < n; k++) {
        const [x, d] = spot();
        if (!inB(d)) continue;
        if (noise2((x0 + x) / 3, d / 2, W.ws + 173) < 0.3) continue;
        const r = (0.5 + 0.5 * rng()) * big, c = rng() < 0.6 ? DUCK : DUCK2, kk = 0.85 + 0.3 * rng();
        out(x, LV + 0.015, -d, r * 1.3, 0.015, r, c[0] * kk, c[1] * kk, c[2] * kk, 1, 0, 0, 0, 1, KIND.OTHER, chorus(6 + gp(x0 + x, d)));
      }
      break;
    }
    case 'reeds': {
      const mp = pen(out, SWAY, true);
      const n = Math.round(clamp(p.rx * p.rd * 0.5 / big, 4, 40));
      const px = PXM / p.d;
      for (let k = 0; k < n; k++) {
        const [x, d] = spot();
        if (!inB(d)) continue;
        const blades = px > 12 ? 7 : 4, r = Math.max(0.025, 0.8 / px);
        for (let b = 0; b < blades; b++) {
          const h = (1.1 + 1.4 * rng()) * (1 + d / 200), lx = (rng() - 0.5) * 0.5 * h, lz = (rng() - 0.5) * 0.3 * h;
          const c = mix3(REED, REED2, rng()), np = h * px > 30 ? 3 : 2;
          const len = Math.hypot(lx, h, lz), q = quatXTo(lx / len, h / len, -lz / len);
          for (let j = 0; j < np; j++) {
            const t = (j + 0.5) / np;
            put(mp, x + lx * t, LV + h * t, -(d + lz * t), (len / np) * 0.55, r * (1.2 - 0.5 * t), h * t / 50, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], KIND.OTHER, SWAY);
          }
          if (rng() < 0.08) put(mp, x + lx, LV + h * 0.92, -(d + lz), r * 1.6, 0.2 * (1 + d / 200), h / 50, CATTAIL[0], CATTAIL[1], CATTAIL[2], 1, 0, 0, 0, 1, KIND.OTHER, SWAY);
        }
        if (out.due()) yield;
      }
      break;
    }
    case 'lotus': {
      const n = Math.round(clamp(p.rx * p.rd * 1 / (big * big), 5, 60));
      for (let k = 0; k < n; k++) {
        const [x, d] = spot();
        if (!inB(d)) continue;
        const r = (0.35 + 0.2 * rng()) * big, h = 0.2 + 0.7 * rng(), q = YAWQ[Math.floor(rng() * 16)];
        out(x, LV + h, -d, r, r * 0.18, r, LOTUS[0], LOTUS[1], LOTUS[2], 1, q[0], q[1], q[2], q[3], KIND.OTHER, chorus(4));
        if (rng() < 0.18) out(x, LV + h + 0.35 * big, -d, 0.14 * big, 0.12 * big, 0.14 * big, LOTUS_FL[0], LOTUS_FL[1], LOTUS_FL[2], 1, 0, 0, 0, 1, KIND.OTHER, chorus(2));
        if (out.due()) yield;
      }
      break;
    }
    case 'log': {
      if (!inB(p.d)) return;
      const o = pen(out, STILL, true), a = (rng() - 0.5) * 1.2, len = 4 + 5 * rng(), r = 0.22 + 0.12 * rng();
      const ca = Math.cos(a), sa = Math.sin(a), x = p.wx - x0;
      const q = quatXTo(ca, 0.03, -sa), n = clamp(Math.ceil(len / (r * 2.5)), 2, 10);
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n - 0.5;
        put(o, x + ca * len * t, LV + r * 0.4, -(p.d + sa * len * t), len / n * 0.62, r, r, LOGC[0], LOGC[1], LOGC[2], 1, q[0], q[1], q[2], q[3], KIND.OTHER);
      }
      // turtles in a row along it (people and animals brighten on the beat: FLASH)
      const nt = rng() < 0.7 ? 2 + Math.floor(rng() * 5) : 0, T = 1.8;
      const f = pen(out, FLASH, true);
      for (let k = 0; k < nt; k++) {
        const t = (k + 0.5) / nt * 0.8 - 0.4, tx = x + ca * len * t, td = p.d + sa * len * t, ty = LV + r * 1.25;
        put(f, tx, ty + 0.06 * T, -td, 0.16 * T, 0.08 * T, 0.13 * T, TURTLE[0], TURTLE[1], TURTLE[2], 1, 0, 0, 0, 1, KIND.OTHER);
        put(f, tx - 0.17 * T, ty + 0.09 * T, -td, 0.05 * T, 0.04 * T, 0.04 * T, 0.2, 0.2, 0.12, 1, 0, 0, 0, 1, KIND.OTHER);
      }
      break;
    }
    case 'knees': {
      // cypress knees round an old stump: grey cones out of the water
      const o = pen(out, STILL, true), n = 6 + Math.floor(rng() * 10), x0c = p.wx - x0;
      if (inB(p.d)) put(o, x0c, LV + 0.6, -p.d, 0.5, 0.6, 0.45, 0.24, 0.21, 0.18, 1, 0, 0, 0, 1, KIND.OTHER);
      for (let k = 0; k < n; k++) {
        const [x, d] = spot();
        if (!inB(d)) continue;
        const h = 0.3 + 0.7 * rng(), c = mix3(C.barkWet, C.bark, 0.4 + 0.4 * rng());
        put(o, x, LV + h * 0.4, -d, 0.13 + 0.08 * h, h * 0.45, 0.13 + 0.08 * h, c[0] * 0.8, c[1] * 0.8, c[2] * 0.8, 1, 0, 0, 0, 1, KIND.OTHER);
        put(o, x, LV + h * 0.85, -d, 0.06 + 0.04 * h, h * 0.22, 0.06 + 0.04 * h, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER);
      }
      break;
    }
    case 'pilings': {
      const o = pen(out, STILL, true), n = 3 + Math.floor(rng() * 6), sp = 2.5 + 1.5 * rng();
      for (let k = 0; k < n; k++) {
        if (rng() < 0.2) continue;
        const x = p.wx - x0 + (k - n / 2) * sp, d = p.d + (rng() - 0.5) * 0.6;
        if (!inB(d)) continue;
        const h = 0.6 + 2.2 * rng(), r = 0.16 + 0.06 * rng();
        const c = mix3([0.2, 0.18, 0.15], [0.42, 0.39, 0.34], rng());
        put(o, x, LV + h * 0.5, -d, r, h * 0.5, r, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER);
        put(o, x, LV + h, -d, r * 0.9, 0.05, r * 0.9, 0.5, 0.47, 0.42, 1, 0, 0, 0, 1, KIND.OTHER);
      }
      break;
    }
  }
}
function* waterPatches(ctx, out, W, dLo, dHi) {
  for (let k = 0; k < PRANGE.length; k++) {
    if (PRANGE[k][1] < dLo || PRANGE[k][0] > dHi) continue;
    for (const { i } of cellsAround(ctx, PCELL, 12)) {
      const p = patchOf(W, i, k);
      if (p) yield* drawPatch(ctx, out, W, p, dLo, dHi);
    }
  }
  for (let s = 0; s < CLUMPS.length; s++) {
    for (const { i } of cellsAround(ctx, CLUMPS[s].cell, 40)) for (const p of skirtOf(W, s, i)) if (p.d < 300) yield* drawPatch(ctx, out, W, p, dLo, dHi);
  }
}

// On the land: dwarf palmettos (a fan of stiff blades from the ground, in grove groups like the
// trees) and tufts of tall grass (they sway), in world cells, thinning with distance.
const PALM = [0.18, 0.3, 0.11], PALM2 = [0.3, 0.4, 0.15], TUFT = [0.3, 0.38, 0.15], TUFT2 = [0.4, 0.44, 0.2];
function* verge(ctx, out, W, dLo, dHi, per) {
  const VC = 6;
  for (const { i } of cellsAround(ctx, VC, 3)) {
    const r = makeRng(hashInts(W.ws, 191, i, Math.round(dLo)));
    for (let k = 0; k < per; k++) {
      const wx = (i + r()) * VC, d = dLo * Math.pow(dHi / dLo, r()), u = r();
      const x = wx - ctx.x0;
      if (x < -2 || x > ctx.length + 2) continue;
      const xi = xAt(W, wx, XP);
      if (d < xi.shore + 1.5 || (d > 30 && hiBlock(W, wx, d)) || r() > 30 / (d + 10)) continue;
      if (xi.w[SECT.HIGH] > 0.6 && d > YD0 - 1) { const fa = fieldAt(W, wx); if ((d > 22 && Math.abs(d - roadD(W, wx)) < 4.5) || (fa && d > FD0 - 1 && d < FD1 + 1) || (fa && fa.type === 'cane' && d < YD1 + 1.5)) continue; }
      const y0 = heightAt(W, wx, d), px = PXM / d;
      if (u < 0.25) {
        // a palmetto
        const tp = pen(out, grove(1 + 2 * (hashInts(W.ws, 192, Math.floor(wx / 4)) & 1)), false);
        const nb = px > 20 ? 14 : 8, L = (1 + 0.6 * r()) * 1.5, rb = Math.max(0.03, 0.6 / px);
        for (let b = 0; b < nb; b++) {
          const a = (b / nb) * Math.PI * 2 + r(), el = 0.5 + 0.8 * r();
          const vx = Math.cos(a) * Math.cos(el), vy = Math.sin(el), vz = Math.sin(a) * Math.cos(el) * 0.8;
          const q = quatXTo(vx, vy, -vz), c = mix3(PALM, PALM2, r());
          // (the fan at the blade's end: a wider flat splat)
          put(tp, x + vx * L * 0.35, y0 + 0.2 + vy * L * 0.35, -(d + vz * L * 0.35), L * 0.3, rb, rb, c[0] * 0.8, c[1] * 0.8, c[2] * 0.8, 1, q[0], q[1], q[2], q[3], KIND.TREE);
          put(tp, x + vx * L * 0.8, y0 + 0.2 + vy * L * 0.8, -(d + vz * L * 0.8), L * 0.26, L * 0.07, rb, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], KIND.TREE);
        }
      } else {
        const mp = pen(out, SWAY, false), nb = px > 20 ? 6 : 3, rb = Math.max(0.03, 0.6 / px);
        for (let b = 0; b < nb; b++) {
          const h = 0.6 + 0.7 * r(), lx = (r() - 0.5) * 0.6 * h, c = mix3(TUFT, TUFT2, r());
          const len = Math.hypot(lx, h), q = quatXTo(lx / len, h / len, 0);
          put(mp, x + lx * 0.5, y0 + h * 0.5, -d, len * 0.5, rb, h * 0.5 / 50, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], KIND.OTHER, SWAY);
        }
      }
      if (out.due()) yield;
    }
  }
}

// Mist lying on the water at dusk, night and dawn (MOVE.VAPOUR): long low translucent veils.
function* mist(ctx, out, W, dLo, dHi, n) {
  const h = hourOf(ctx);
  const k = h > 18.5 || h < 8 ? 1 : 0;
  if (!k) return;
  const rng = makeRng(hashInts(W.ws, 181, ctx.index, Math.round(dLo)));
  const m = Math.round(n * k);
  for (let i = 0; i < m; i++) {
    const d = dLo * Math.pow(dHi / dLo, rng()), x = rng() * ctx.length;
    if (d > xAt(W, ctx.x0 + x, XP).shore + 30) continue;
    const sx = (6 + 10 * rng()) * (1 + d / 150), sy = 0.4 + 0.9 * rng() + d * 0.003;
    out(x, LV + 0.3 + sy * 0.7, -d, sx, sy, sx * 0.4, 0.66, 0.68, 0.7, 0.12 + 0.1 * rng(), 0, 0, 0, 1, KIND.OTHER, VAPOUR);
    if (out.due()) yield;
  }
}
// FIREFLIES at dusk and night: small yellow-green lights over the water's margins and under the
// trees. Scattered ones answer the small pulse (hats and snares) by themselves, as every light does;
// along some banks a band of them strung along the line is tagged MOVE.CHASE, so at a steady tempo
// a wave of flares runs down the bank. Their images glow in the black water.
const FIRE = [[0.78, 1, 0.3], [0.9, 1, 0.42], [0.62, 1, 0.24]];
function* fireflies(ctx, out, W, dLo, dHi, n) {
  const fh = fireflyHour(ctx);
  if (fh <= 0) return;
  n = Math.round(n * fh);
  const rng = makeRng(hashInts(W.ws, 185, ctx.index, Math.round(dLo)));
  const p = pen(out, 0, true);
  for (let i = 0; i < n; i++) {
    const d = dLo + (dHi - dLo) * Math.pow(rng(), 1.4), x = rng() * ctx.length, wx = ctx.x0 + x;
    const xi = xAt(W, wx, XP);
    // (over the margins: near the shore, round the islands' trees, over the reeds)
    if (d > xi.shore + 20 || (d < xi.shore - 60 && rng() < 0.6)) continue;
    const c = FIRE[Math.floor(rng() * 3)], s = 0.05 + 0.04 * rng() + d * 0.0006;
    const y = (d > xi.shore ? heightAt(W, wx, d) : LV) + 0.4 + 3 * rng();
    put(p, x, y, -d, s, s, s, c[0], c[1], c[2], 0.9, 0, 0, 0, 1, KIND.LIGHT);
    if (out.due()) yield;
  }
  // the chasing bands: in stretches of the line chosen by world noise, a string of fireflies a
  // metre or two apart along one distance
  const band = noise1(ctx.x0 / 700, W.ws + 187);
  if (band < 0.45 || fh < 0.5) return;
  const cp = pen(out, CHASE, true);
  for (const bd of [14, 26, 60]) {
    if (bd < dLo || bd >= dHi) continue;
    for (let wx = Math.ceil(ctx.x0 / 1.7) * 1.7; wx < ctx.x0 + ctx.length; wx += 1.7) {
      const h = hashInts(W.ws, 188, Math.round(wx * 10), bd) / 4294967296;
      if (h < 0.35 || noise1(wx / 90, W.ws + 189 + bd) < 0.4) continue;
      const d = bd + (h - 0.5) * 4, c = FIRE[Math.floor(h * 30) % 3], s = 0.06 + d * 0.0006;
      put(cp, wx - ctx.x0, LV + 0.6 + 1.8 * ((h * 7) % 1), -d, s, s, s, c[0], c[1], c[2], 0.95, 0, 0, 0, 1, KIND.LIGHT, CHASE);
      if (out.due()) yield;
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Bands
// ---------------------------------------------------------------------------------------------
function* trackside(ctx, emit) {
  const W = world(ctx);
  const out = makeOut(ctx, emit, { zMargin: 1 });
  out.limit = ctx.count * 0.45;
  yield* waterPatches(ctx, out, W, ctx.zNear, ctx.zFar);
  yield* shellRoad(ctx, out, W);
  yield* verge(ctx, out, W, 9, ctx.zFar, 7);
  yield* fireflies(ctx, out, W, 6, ctx.zFar, Math.round(120 * out.density));
  out.limit = Infinity;
  yield* fillSurface(ctx, out, W, { dNear: 3, power: 1.2, cover: 3.5 });
}
function* near(ctx, emit) {
  const W = world(ctx);
  const out = makeOut(ctx, emit);
  out.limit = ctx.count * 0.72;
  {
    const night = lightsOn(ctx);
    // (the boardwalks and the moss set pieces first: the allowance must never cut them off part-drawn)
    yield* boardwalks(ctx, out, W, night);
    yield* mossTrees(ctx, out, W, ctx.zNear, ctx.zFar);
    yield* leaners(ctx, out, W, ctx.zNear, ctx.zFar);
    yield* sites(ctx, out, W, ctx.zNear, ctx.zFar, night);
    yield* hiSites(ctx, out, W, ctx.zNear, ctx.zFar, night);
    yield* shellRoad(ctx, out, W);
    yield* fields(ctx, out, W, ctx.zNear, ctx.zFar);
    yield* riverBoats(ctx, out, W, ctx.zNear, ctx.zFar, night);
    yield* life(ctx, out, W, ctx.zNear, ctx.zFar, ctx.dials.scale || 0);
    yield* fliers(ctx, out, W);
    yield* forestEdge(ctx, out, W, ctx.zNear, ctx.zFar);
    yield* highOaks(ctx, out, W, ctx.zNear, ctx.zFar);
    yield* clumps(ctx, out, W, ctx.zNear, ctx.zFar);
    yield* waterPatches(ctx, out, W, ctx.zNear, ctx.zFar);
    yield* verge(ctx, out, W, ctx.zNear, 200, 2);
  }
  out.limit = Infinity;
  yield* fireflies(ctx, out, W, ctx.zNear, 160, Math.round(260 * out.density));
  yield* mist(ctx, out, W, 70, ctx.zFar, Math.round(50 * out.density));
  yield* fillSurface(ctx, out, W, { power: 1.5, cover: 3 });
}
function* mid(ctx, emit) {
  const W = world(ctx);
  const out = makeOut(ctx, emit);
  out.limit = ctx.count * 0.6;
  {
    yield* hiSites(ctx, out, W, ctx.zNear, ctx.zFar, lightsOn(ctx));
    yield* riverBoats(ctx, out, W, ctx.zNear, ctx.zFar, lightsOn(ctx));
    yield* forestEdge(ctx, out, W, ctx.zNear, ctx.zFar);
    yield* highOaks(ctx, out, W, ctx.zNear, ctx.zFar);
    yield* clumps(ctx, out, W, ctx.zNear, ctx.zFar);
  }
  out.limit = Infinity;
  yield* mist(ctx, out, W, ctx.zNear, 1500, Math.round(40 * out.density));
  yield* fillSurface(ctx, out, W, { power: 1.25, cover: 3, maxR: 0.05 });
}
// The far band: flat country to the horizon. A ragged line of crowns (the swamp forest beyond, seen
// over the near forest where that is low or across the river), the tall radio masts of the delta
// with their red lights, and at night the lights of far towns and refineries along the river.
function* far(ctx, emit) {
  const W = world(ctx);
  const out = makeOut(ctx, emit, { zMargin: 600 });
  const night = lightsOn(ctx), x0 = ctx.x0, L = ctx.length;
  out.limit = ctx.count * 0.5;
  const tp = pen(out, STILL, false);
  for (let wx = x0; wx < x0 + L;) {
    const d = 3100 + 1800 * noise1(wx / 900, W.ws + 601), st = d * 0.009;
    const h = 22 + 12 * noise1(wx / 140, W.ws + 602) + (noise1(wx / 37, W.ws + 603) > 0.8 ? 10 : 0), k = 0.8 + 0.3 * noise1(wx / 23, W.ws + 604);
    put(tp, wx - x0, LV + h * 0.4, -d, st * 0.9, h * 0.42, st, 0.04 * k, 0.06 * k, 0.035 * k, 1, 0, 0, 0, 1, KIND.TREE);
    wx += st;
    if (out.due()) yield;
  }
  for (const { i } of cellsAround(ctx, 7000, 0)) {
    const r = makeRng(hashInts(W.ws, 611, i)), wx = (i + r()) * 7000;
    if (wx < x0 || wx >= x0 + L) continue;
    const d = 4000 + 7000 * r(), H = 180 + 140 * r(), x = wx - x0;
    bar(tp, [x, LV, -d], [x, LV + H, -d], 0.9 + d * 0.0003, [0.32, 0.32, 0.34], 12, KIND.MAST);
    for (let k = 1; k <= 4; k++) put(pen(out, 0, false), x, LV + H * k / 4, -d, 1.2 + d * 0.0003, 1.2 + d * 0.0003, 1, 1, 0.1, 0.05, 1, 0, 0, 0, 1, KIND.LIGHT);
  }
  if (night) {
    const lp = pen(out, 0, false);
    for (const { i } of cellsAround(ctx, 2600, 0)) {
      const r = makeRng(hashInts(W.ws, 621, i));
      if (r() > 0.55) continue;
      const wx0 = (i + r()) * 2600, d0 = 4500 + 6000 * r(), n = 20 + Math.floor(r() * 60), refinery = r() < 0.35;
      for (let k = 0; k < n; k++) {
        const wx = wx0 + (r() - 0.5) * 900, x = wx - x0;
        if (x < 0 || x >= L) continue;
        const d = d0 + (r() - 0.5) * 500, y = LV + 2 + (refinery ? 60 * r() * r() : 8 * r());
        const c = r() < 0.7 ? [1, 0.62, 0.26] : [1, 0.92, 0.7], sz = 1.2 + d * 0.0003;
        put(lp, x, y, -d, sz, sz, sz, c[0], c[1], c[2], 0.9, 0, 0, 0, 1, KIND.LIGHT);
      }
      if (refinery) { const x = wx0 - x0; if (x >= 0 && x < L) { put(lp, x, LV + 70, -d0, 4, 7, 3, 1, 0.55, 0.15, 0.9, 0, 0, 0, 1, KIND.LIGHT); put(pen(out, VAPOUR, false), x + 20, LV + 110, -d0, 40, 25, 30, 0.3, 0.25, 0.22, 0.25, 0, 0, 0, 1, KIND.OTHER, VAPOUR); } }
    }
  }
  out.limit = Infinity;
  yield* fillSurface(ctx, out, W, { power: 1.1, cover: 3, maxR: 0.03 });
}

export const bayouBiome = {
  name: 'bayou',
  palette: PAL,
  // flat country at the water: the shared terrain (which events stand things on) lies at the water
  // level beyond the trestle; the biome's own heights come from heightAt()
  terrain: { cutting: -LV, roll: 0, rise: 0, hills: 0, mountains: 0 },
  hazeDist: 4000,
  shares: { trackside: 0.1, near: 0.56, mid: 0.28, far: 0.06 },
  slots: { dawn: 0.26, day: 0.2, dusk: 0.34, night: 0.2 },
  beatKinds: [KIND.LIGHT],
  sky: { stars: 1.05, deep: 0.3 },
  generators: { trackside, near, mid, far },
  // where a show should stand here: this scenery's own ground (events.js)
  ground: (wx, d, terrain) => world({ terrain }).H(wx, d),
};
export const _debug = { fieldOf, world, xAt, heightAt, sectOf, clumpOf, siteOf, hiSiteOf, steamerOf, towOf, edgeTree, oakOf, walkOf, walkD, spurEnd, mossTreeOf, leanOf, SECLEN };
