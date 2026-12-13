// "Salt flat": a desert railway across vast pale flats. Salt pan and dry lake bed, cracked crust,
// sparse scrub, far mesas and buttes, an enormous sky. Emptiness is the point, so the biome spends
// its splats on three things: a strong ground texture rushing past up close (crust polygons, cracks,
// wind streaks, tyre tracks), a clear rhythm from the telegraph-pole line, and a few crisp, tall
// silhouettes at great distance (mesas, buttes and a layered blue-violet range).
//
// Everything that has to line up between chunks or bands (cracks, roads, fences, pole lines, pools,
// mesas, landmarks) is a pure function of WORLD x and distance, hashed from the world seed, as in
// downs.js. Only the ground fill uses the chunk's own rng.
//
// Surreal dials (all 0 at level 0, so level 0 shows none of this):
//   scale     a monolith and mesas of impossible height
//   topology  mesas floating above the flat with their scree hanging beneath; the flat turning into
//             a perfect pale mirror band toward the horizon
//   logic     the same water tower repeating along the line, each time slightly wrong
import { hashInts, hashString, makeRng, noise1, noise2 } from '../rng.js';
import { makeTerrain } from '../terrain.js';
import {
  KIND, MOVE, makeOut, worldSeed, worldRng, worldHash, cellsAround, groundY, fillGround, blob, stick, wires, rock,
  house, monolith, lamp, detail, jitter, mul3, mix3, shade, smooth, clamp, lerp, quatYaw, quatRoll, quatUpTo, norm3,
  strut, quatXTo, blade,
  facetRock, grove, chorus, swayStrut,
} from './kit.js';


const PAL = {
  ground: [0.74, 0.7, 0.62],
  foliage: [0.36, 0.39, 0.26],
  scrub: [0.42, 0.44, 0.32],
  rock: [0.5, 0.4, 0.32],
  hedge: [0.4, 0.4, 0.3],
  ballast: [0.46, 0.44, 0.41],
};

const SALT = [0.74, 0.72, 0.66];        // pale crust
const DUST = [0.68, 0.62, 0.52];        // warmer dusty patches
const CRACK = [0.45, 0.4, 0.34];
const POOL = [0.68, 0.76, 0.8];        // shallow pools: lighter and bluer than the ground
const MIRROR = [0.7, 0.78, 0.86];
// strata of the mesas: ochre, rust, cream, buff, brick, pale, umber
const STRATA = [
  [0.72, 0.52, 0.3], [0.6, 0.34, 0.22], [0.76, 0.7, 0.54], [0.68, 0.56, 0.4],
  [0.52, 0.28, 0.2], [0.74, 0.66, 0.52], [0.42, 0.29, 0.21],
];
const SKY_LOW = [0.7, 0.76, 0.84];

// ---------------------------------------------------------------------------------------------
// Ground colour: one pure function of world position, shared by all four bands
// ---------------------------------------------------------------------------------------------

// Jittered-grid Voronoi cells of size S: the crust polygons. Feature point of cell (i, j).
function feat(wsd, salt, S, i, j) {
  const h = hashInts(wsd, salt, i, j);
  return [(i + 0.14 + 0.72 * ((h & 1023) / 1023)) * S, (j + 0.14 + 0.72 * (((h >>> 10) & 1023) / 1023)) * S, h];
}
const VOUT = [0, 0];
// Half the gap between nearest and second nearest feature point (about the distance to a crack) and
// a hash of the nearest cell.
function vor(wsd, salt, S, wx, d) {
  const ci = Math.floor(wx / S), cj = Math.floor(d / S);
  let d1 = 1e9, d2 = 1e9, id = 0;
  for (let j = cj - 1; j <= cj + 1; j++) {
    for (let i = ci - 1; i <= ci + 1; i++) {
      const f = feat(wsd, salt, S, i, j);
      const dd = Math.hypot(wx - f[0], d - f[1]);
      if (dd < d1) { d2 = d1; d1 = dd; id = f[2]; } else if (dd < d2) d2 = dd;
    }
  }
  VOUT[0] = (d2 - d1) * 0.5; VOUT[1] = id;
  return VOUT;
}

// Polygon size by distance: small crust near the line, bigger cells further out (they are only
// readable out to about 100 times their size's perspective compression).
function tier(d) { return d < 42 ? 0 : d < 170 ? 1 : d < 520 ? 2 : 3; }
const TIER_S = [3.2, 12, 45, 170];

// ---------------------------------------------------------------------------------------------
// Country: the line runs through four kinds of ground, a stretch of STRETCH metres each, dealt so
// that all four pass in any four stretches and none follows itself. The ground itself changes, not
// only what stands on it:
//   0 works    the grey-buff cracked pan with its pools (salt works, old industry)
//   1 roadside a dusty steppe of straw tussocks, no crust (motels, stations, windmills, herds)
//   2 wild     the flat under a few centimetres of water: a mirror of the sky out to the range
//   3 record   blinding white salt in clean polygons, bare of scrub (speed camps, flags, cones)
// country(wsd, wx, d) leaves each kind's share of a spot in CW (they sum to 1); the shares cross
// over about BLEND metres at a border, and the border wanders with distance so it is never a
// ruled line square to the track.
// ---------------------------------------------------------------------------------------------
const STRETCH = 1800, BLEND = 320;
const CW = [1, 0, 0, 0];
let kindWs = -1;
const kindCache = new Map();
function stretchKind(wsd, k) {
  if (wsd !== kindWs) { kindCache.clear(); kindWs = wsd; }
  let v = kindCache.get(k);
  if (v !== undefined) return v;
  const perm = (b) => {
    const h = hashInts(wsd, 205, b), p = [0, 1, 2, 3];
    for (let i = 3, q = h; i > 0; i--, q = Math.floor(q / 7)) { const j = q % (i + 1), t = p[i]; p[i] = p[j]; p[j] = t; }
    return p;
  };
  const b = Math.floor(k / 4), p = perm(b);
  if (p[0] === perm(b - 1)[3]) { const t = p[0]; p[0] = p[1]; p[1] = t; }
  v = p[k - b * 4];
  if (kindCache.size > 4000) kindCache.clear();
  kindCache.set(k, v);
  return v;
}
function country(wsd, wx, d) {
  const wxe = d > 12 ? wx + (noise2(wx / 420, d / 160, wsd + 221) - 0.5) * 300 * smooth(12, 150, d) : wx;
  const k = Math.floor(wxe / STRETCH), t = wxe - k * STRETCH;
  CW[0] = CW[1] = CW[2] = CW[3] = 0;
  const a = stretchKind(wsd, k);
  if (t < BLEND / 2) { const m = 0.5 * (1 - smooth(0, BLEND / 2, t)); CW[a] += 1 - m; CW[stretchKind(wsd, k - 1)] += m; }
  else if (t > STRETCH - BLEND / 2) { const m = 0.5 * (1 - smooth(0, BLEND / 2, STRETCH - t)); CW[a] += 1 - m; CW[stretchKind(wsd, k + 1)] += m; }
  else CW[a] = 1;
  return CW;
}
// How much of a spot lies under the wild country's sheet of water (0..1). It begins a little way
// from the line, with a broken shore, and bars of crust stand out of it here and there.
function floodAmount(wsd, wx, d) {
  if (d < 9.5 || d > 4300) return 0;
  const w = country(wsd, wx, d)[2];
  if (w <= 0.28) return 0;
  const n = noise2(wx / (90 + 0.4 * d), d / (14 + 0.12 * d), wsd + 223);
  // the shore swings in and out along the line, 10 to 30 m off: the water comes in past the old
  // pole line, so half of what the window shows below the horizon is mirror
  const shore = 10 + 18 * smooth(0.3, 0.8, noise1(wx / 190, wsd + 225));
  return smooth(0.36, 0.5, w * (0.5 + 1.1 * n) * smooth(shore, shore + 7, d + 6 * (n - 0.5))) * smooth(0.28, 0.34, w) * (1 - smooth(3900, 4300, d));
}

// ---------------------------------------------------------------------------------------------
// THE MIRROR. The wild country's water is a level sheet at LVL, a few centimetres deep, and a
// level sheet of still water is a mirror: what stands in it and beyond it is drawn a second time,
// reflected through the water plane (y' = LVL - (y - LVL), the splat's turn reflected with it, see
// mirrorOut), which is right from every place the train sees it from and at every distance. Four
// things make the picture:
//   the ground is levelled to LVL under the wild country (levelTerrain), out to the foot of the
//     range, so the sheet is a plane and what stands in it stands on it;
//   the water itself is a thin veil (veilOut) over that mirror world, not a painted floor: as
//     opaque as Fresnel's law makes the pale bottom show at the angle the eye looks down at it
//     (most of it close by, next to nothing from 100 m out), thicker where wind ruffles it;
//   dry ground stays opaque, so an image shows only where water lies between it and the eye;
//   behind every image, at the far edge of the far band, hangs the sky's own image (skyMirror):
//     a curtain below the plane that the haze turns to the colour of the sky at the horizon.
// Images are splats like any other and come out of the allowance of the band their thing is in.
// ---------------------------------------------------------------------------------------------
const LVL = -0.85;                    // the sheet's height: the flat beside the line's bank
const EYE_W = 2.6 - LVL;              // the eye above it
// How far the ground at a spot is drawn down (or up) to the sheet's level: all the way wherever
// floodAmount() can be above zero, easing back to the terrain's own height across the rest of a
// border with dry country and at the foot of the range.
function levelAmount(wsd, wx, d) {
  if (d < 6 || d > 5800) return 0;
  const k = Math.floor(wx / STRETCH), t = wx - k * STRETCH;     // (a border wanders 150 m and blends over 160)
  if (stretchKind(wsd, k) !== 2 && !(t < 330 && stretchKind(wsd, k - 1) === 2) && !(t > STRETCH - 330 && stretchKind(wsd, k + 1) === 2)) return 0;
  return smooth(0.04, 0.28, country(wsd, wx, d)[2]) * smooth(6, 10, d) * (1 - smooth(4300, 5800, d));
}
// Whether a wild stretch (or the blend at its ends) lies anywhere between xa and xb.
function wildNear(wsd, xa, xb) {
  for (let k = Math.floor((xa - 330) / STRETCH); k <= Math.floor((xb + 330) / STRETCH); k++) if (stretchKind(wsd, k) === 2) return true;
  return false;
}
const levelCache = new WeakMap();
function levelTerrain(terrain, wsd) {
  let t = levelCache.get(terrain);
  if (t) return t;
  const base = terrain.height;
  t = { ...terrain, height: (wx, d) => { const h = base(wx, d), f = levelAmount(wsd, wx, d); return f > 0 ? h + (LVL - h) * f : h; } };
  levelCache.set(terrain, t);
  return t;
}
// A chunk's ctx with the levelled terrain in place of the shared one (every generator starts with
// it, so the kit's props and the fill stand on the same ground as everything drawn here).
function levelled(ctx) { return { ...ctx, terrain: levelTerrain(ctx.terrain, worldSeed(ctx)) }; }
// Set by flatColor() for the spot it has just coloured: how far under the sheet it lies (0..1), and
// how much thicker than calm water the veil is there. veilOut reads them for the fill's next splat.
let VEIL = 0, VEIL_K = 1;
const WATER_NEAR = [0.56, 0.67, 0.8], WHITE = [0.79, 0.79, 0.77], STEPPE = [0.6, 0.52, 0.4], STEPPE2 = [0.7, 0.63, 0.47];

function poolNoise(wsd, wx, d) {
  // pools are long in x and shallow in depth near the line, so they read as patches, not a band
  const sd = 30 + 0.25 * d;
  return noise2(wx / (110 + 0.45 * d), d / sd, wsd + 9) * 0.75 + noise2(wx / 60, d / (12 + 0.1 * d), wsd + 12) * 0.25;
}
function poolAmount(wsd, wx, d) {
  if (d < 14) return 0;
  const gate = smooth(0.4, 0.58, noise1(wx / 1900, wsd + 10));
  const m = poolNoise(wsd, wx, d);
  return gate * smooth(0.6, 0.67, m);
}
// Any standing water at a spot: a pool, or the flooded country.
const waterAmount = (wsd, wx, d) => Math.max(poolAmount(wsd, wx, d), floodAmount(wsd, wx, d));

// Wet crust around the pools, a darker rim. 0..1
function poolRim(wsd, wx, d) {
  if (d < 14) return 0;
  const gate = smooth(0.4, 0.58, noise1(wx / 1900, wsd + 10));
  const m = poolNoise(wsd, wx, d);
  return gate * smooth(0.5, 0.6, m) * (1 - smooth(0.6, 0.68, m));
}

function flatColor(ctx, wx, d, rng, o = {}) {
  const wsd = worldSeed(ctx);
  const t = tier(d), S = TIER_S[t];
  const pa = noise2(wx / 260, d / 260, wsd + 5);
  const pb = noise2(wx / 40, d / 40, wsd + 6);
  // wind-drawn streaks along the track: pale and dark bands, long in x
  const st = noise2(wx / (60 + 0.2 * d), d / (2.5 + 0.02 * d), wsd + 8);
  let c = mix3(SALT, DUST, smooth(0.45, 0.8, pa) * 0.6);
  let k = (0.9 + 0.2 * pb) * (0.94 + 0.12 * st);
  VEIL = 0;
  // the country: white salt in the record stretches, straw-and-dust steppe by the road
  const cw = country(wsd, wx, d), wSteppe = cw[1], wWhite = cw[3], wFlood = cw[2];
  if (wWhite > 0) { c = mix3(c, WHITE, wWhite); k = lerp(k, 0.955 + 0.045 * pb + 0.03 * (st - 0.5), wWhite); }
  if (wSteppe > 0) {
    const tus = noise2(wx / (9 + 0.05 * d), d / (5 + 0.04 * d), wsd + 224);
    c = mix3(c, mix3(STEPPE, STEPPE2, smooth(0.3, 0.75, 0.6 * pa + 0.4 * tus)), wSteppe);
    // stony patches and worn grass: small dark and pale flecks, so the dust is not one smooth sheet
    const fl = noise2(wx / (1.6 + 0.03 * d), d / (1.1 + 0.02 * d), wsd + 226);
    k *= 1 + wSteppe * (0.3 * (fl - 0.5) - 0.12 * smooth(0.62, 0.8, tus));
  }
  // crust polygons: tone per cell, a pale raised rim, a dark crack (none under the steppe's dust)
  if (!o.noCells && wSteppe < 0.6) {
    const v = vor(wsd, 900 + t, S, wx, d);
    const e = v[0] / S, cellTone = ((v[1] >>> 20) & 255) / 255 - 0.5;
    const amp = (t === 0 ? 0.2 : t === 1 ? 0.16 : 0.12) * (1 - 0.6 * wWhite) * (1 - wSteppe / 0.6);
    k *= 1 + amp * cellTone;
    if (wSteppe < 0.3) { if (e < 0.02) k *= 0.7; else if (e < 0.05) k *= 0.85; else if (e < 0.1) k *= 1.04; }
  }
  c = mul3(c, k);
  // the flooded country: a skin of water that carries the low sky, darker and bluer close by,
  // with long pale ripples; the crust shows through at its shore
  if (wFlood > 0.02) {
    const fl = floodAmount(wsd, wx, d);
    if (fl > 0) {
      // (the sheet is a veil over the mirror world, see THE MIRROR: its own colour is the pale wet
      // bottom seen through it, and the sky's where a breath of wind ruffles it in long bands)
      const fw = smooth(0.15, 0.9, fl);
      const ruf = smooth(0.6, 0.82, noise2(wx / (80 + 0.6 * d), d / (5 + 0.07 * d), wsd + 227)) * (0.4 + 0.6 * smooth(0.35, 0.65, noise2(wx / 700, d / 300, wsd + 228)));
      const bottom = mix3(mix3(c, [0.62, 0.71, 0.8], 0.6), SKY_LOW, 0.75 * ruf);
      c = mix3(mix3(c, [0.5, 0.48, 0.44], 0.5 * smooth(0, 0.3, fl)), bottom, fw);
      VEIL = fw; VEIL_K = 1 + 3 * ruf;
    }
  }
  // pools
  const dry = 1 - Math.max(wSteppe, wWhite);
  const pool = dry > 0 ? poolAmount(wsd, wx, d) * dry : 0;
  const rim = dry > 0 ? poolRim(wsd, wx, d) * dry : 0;
  if (rim > 0) c = mix3(c, [0.5, 0.47, 0.42], 0.55 * rim);
  if (pool > 0) c = mix3(c, mix3(POOL, SKY_LOW, smooth(100, 1500, d) * 0.6), pool * 0.92);
  // dry washes: darker thin lines winding across the mid ground
  if (d > 250 && d < 3200) {
    const u = d / 150 + 1.8 * noise1(wx / 800, wsd + 21);
    const f = Math.abs(u - Math.floor(u) - 0.5);
    if (f > 0.465 && noise2(wx / 900, d / 400, wsd + 22) > 0.5) c = mul3(c, 0.8);
  }
  // tyre tracks and wheel ruts beside the line
  if (d < 32) {
    for (let q = 0; q < 2; q++) {
      const dc = (q === 0 ? 10.6 : 12.0) + 0.7 * (noise1(wx / 55, wsd + 30) - 0.5);
      if (Math.abs(d - dc) < 0.22) c = mul3(c, 0.78);
    }
  }
  // level 1: the flat becomes a perfect mirror band toward the horizon
  const topo = (ctx.dials && ctx.dials.topology) || 0;
  if (topo > 0 && d > 300) {
    const m = topo * smooth(300, 1300, d) * (0.6 + 0.4 * noise1(wx / 3000, wsd + 40));
    c = mix3(c, mix3(MIRROR, [0.82, 0.84, 0.86], smooth(1200, 6000, d) * 0.7), clamp(m * 1.7, 0, 0.94));
  }
  // far ground merges toward blue-violet
  if (d > 3000) c = mix3(c, [0.5, 0.46, 0.56], smooth(3000, 9000, d) * 0.6);
  return jitter(c, rng, o.jit != null ? o.jit : 0.03);
}

// Lift (metres) that lets a thin mark on the ground show over the flat discs of the fill: marks are
// depth-sorted with the ground, and a mark at height h shows where the ground about d*h/3.4 further
// out shows, so it needs h >~ 3.4 r / d to clear discs of radius r (about 0.02 d at most).
const lift = (d) => clamp(0.05 + 0.02 * d * 0.6, 0.06, 0.6);

// ---------------------------------------------------------------------------------------------
// Cracks: the edges of the same Voronoi cells that tint the ground, drawn as thin dark lines
// ---------------------------------------------------------------------------------------------
function* cracks(ctx, out, o) {
  const { S, salt, dLo, dHi } = o;
  const wsd = worldSeed(ctx);
  const cache = new Map();
  const F = (i, j) => { const key = i * 131072 + j; let f = cache.get(key); if (!f) { f = feat(wsd, salt, S, i, j); cache.set(key, f); } return f; };
  const margin = S * 1.2;
  const i0 = Math.floor((ctx.x0 - margin) / S), i1 = Math.floor((ctx.x0 + ctx.length + margin) / S);
  const j0 = Math.max(0, Math.floor(dLo / S) - 1), j1 = Math.floor(dHi / S) + 1;
  const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
  const dens = Math.min(1, Math.sqrt(out.density));
  const stepK = o.stepK || 1;
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const A = F(i, j);
      for (const [di, dj] of dirs) {
        const B = F(i + di, j + dj);
        const mx = (A[0] + B[0]) / 2, md = (A[1] + B[1]) / 2;
        if (md < dLo - S || md > dHi + S || out.n >= out.limit) continue;
        // none across a place standing low on the flat: a crack is lifted off the ground to show
        // over the fill, and in front of a salt cone or a jeep it would be drawn across its foot
        if (o.zones && o.zones.some((z) => mx > z.xa && mx < z.xb && md > z.da - 14 && md < z.db)) continue;
        const ax = A[0] - B[0], ad = A[1] - B[1], L = Math.hypot(ax, ad) || 1;
        const ex = -ad / L, ed = ax / L;                    // unit vector along the bisector
        const q = quatYaw(Math.atan2(ed, ex));
        const ds = Math.max(0.07, 0.0045 * md * stepK) / dens;
        const wid = Math.max(0.035, 0.0035 * md);
        for (let t = -S * 0.95; t <= S * 0.95; t += ds) {
          const px = mx + ex * t, pd = md + ed * t;
          if (pd < dLo || pd > dHi || px < ctx.x0 - 1 || px > ctx.x0 + ctx.length + 1) continue;
          const dA = Math.hypot(px - A[0], pd - A[1]);
          const ci = Math.floor(px / S), cj = Math.floor(pd / S);
          let ok = true;
          for (let jj = cj - 1; jj <= cj + 1 && ok; jj++) {
            for (let ii = ci - 1; ii <= ci + 1; ii++) {
              if ((ii === i && jj === j) || (ii === i + di && jj === j + dj)) continue;
              const C = F(ii, jj);
              if (Math.hypot(px - C[0], pd - C[1]) < dA - 0.01) { ok = false; break; }
            }
          }
          if (!ok) continue;
          // water hides the cracks and the steppe has none; on the white salt they are pale seams
          const cw = country(wsd, px, pd), wWhite = cw[3], wSteppe = cw[1];
          const h = hashInts(wsd, salt, Math.floor(px * 3), Math.floor(pd * 3)) / 4294967296;
          if (wSteppe > 0.25 + 0.4 * h) continue;
          if ((wSteppe < 0.99 && wWhite < 0.99 && poolAmount(wsd, px, pd) * (1 - Math.max(wSteppe, wWhite)) > 0.3) || floodAmount(wsd, px, pd) > 0.3) continue;
          const c = mul3(mix3(CRACK, [0.6, 0.57, 0.52], wWhite), 0.85 + 0.3 * h);
          const x = px - ctx.x0;
          out(x, groundY(ctx, x, pd) + lift(pd), -pd, ds * 0.8, 0.006, wid * 0.5, c[0], c[1], c[2], 0.9, q[0], q[1], q[2], q[3], KIND.GROUND);
        }
        if (out.due()) yield;
      }
    }
    yield;
  }
}

// Long thin marks along x: wind streaks and tyre tracks. Continuous along the line, so they stay
// crisp under motion blur. Tyre tracks are world-placed lines of splats.
function* tyreTracks(ctx, out) {
  const wsd = worldSeed(ctx);
  const dens = Math.min(1, Math.sqrt(out.density));
  const step = 0.3 / dens;
  for (let q = 0; q < 2; q++) {
    for (let x = step / 2; x < ctx.length; x += step) {
      const wx = ctx.x0 + x;
      const dc = (q === 0 ? 10.6 : 12.0) + 0.7 * (noise1(wx / 55, wsd + 30) - 0.5);
      const ang = Math.atan2(0.7 * (noise1((wx + 1) / 55, wsd + 30) - noise1(wx / 55, wsd + 30)), 1);
      const qq = quatYaw(ang);
      if (floodAmount(wsd, wx, dc) > 0.3) continue;       // (under the wild country's water)
      const broken = noise1(wx / 25, wsd + 31) < 0.12 ? 0.4 : 1;
      const c = mul3([0.5, 0.44, 0.36], 0.9 + 0.2 * noise1(wx * 1.7, wsd + 32));
      out(x, groundY(ctx, x, dc) + lift(dc), -dc, step * 0.8, 0.008, 0.11, c[0], c[1], c[2], 0.85 * broken, qq[0], qq[1], qq[2], qq[3], KIND.GROUND);
    }
    if (out.due()) yield;
  }
}

function* streaks(ctx, out, n) {
  const rng = ctx.rng;
  for (let i = 0; i < n; i++) {
    const d = 7.5 * Math.pow(ctx.zFar / 7.5, rng() ** 1.3);
    const x = rng() * ctx.length, wx = ctx.x0 + x;
    const len = (1.2 + 5 * rng()) * (0.5 + d / 25);
    const wid = (0.1 + 0.3 * rng()) * (0.4 + d / 16);
    const pale = rng() < 0.5;
    const c = mul3(flatColor(ctx, wx, d, rng, { noCells: true }), pale ? 1.08 : 0.88);
    if (VEIL > 0.3) continue;                  // none on the water
    out(x, groundY(ctx, x, d) + lift(d) * 0.7, -d, len * 0.5, 0.006, wid * 0.5, c[0], c[1], c[2], 0.65, 0, 0, 0, 1, KIND.GROUND);
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// Shape helpers: oriented panels, boxes, tubes, cones, wheels, shaped splats
// ---------------------------------------------------------------------------------------------

// Rotation whose x axis is the unit vector a and whose y axis is b made perpendicular to it.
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
// A shaped splat: an ellipsoid with radius a along the direction (ux, uy, uz), b and c across it.
function ell(out, x, y, z, a, b, c, ux, uy, uz, col, kind, o = 1) {
  const ul = Math.hypot(ux, uy, uz) || 1;
  const q = Math.abs(uy / ul) > 0.98 ? quatBasis(ux / ul, uy / ul, uz / ul, 1, 0, 0) : quatBasis(ux / ul, uy / ul, uz / ul, 0, 1, 0);
  out(x, y, z, a, b, c, col[0], col[1], col[2], o, q[0], q[1], q[2], q[3], kind);
}
// An `out` that tags every splat with a motion class (kit.js MOVE): strut() and out.q have no slot.
// A class given explicitly by the caller wins (so a vehicle wrapped STILL, a flag or a plume inside a
// place wrapped in a grove keeps its own), and ground splats (shadows, tracks, brine, dykes) are
// never tagged: the land does not answer the beat.
function withMove(out, move) {
  const m = (x, y, z, sx, sy, sz, r, g, b, o = 1, qx = 0, qy = 0, qz = 0, qw = 1, kind = KIND.OTHER, mv = 0) => out(x, y, z, sx, sy, sz, r, g, b, o, qx, qy, qz, qw, kind, mv || (kind === KIND.GROUND ? 0 : move));
  m.q = (x, y, z, sx, sy, sz, c, o, q, k) => out(x, y, z, sx, sy, sz, c[0], c[1], c[2], o, q ? q[0] : 0, q ? q[1] : 0, q ? q[2] : 0, q ? q[3] : 1, k, k === KIND.GROUND ? 0 : move);
  m.due = out.due; m.left = out.left; m.density = out.density; m.detailK = out.detailK; m.ctx = out.ctx;
  Object.defineProperty(m, 'n', { get: () => out.n });
  Object.defineProperty(m, 'limit', { get: () => out.limit, set: (v) => { out.limit = v; } });
  return m;
}
// An `out` that draws every splat standing above the sheet a second time, as its image in the
// water (see THE MIRROR): the same x and distance, y' = LVL - (y - LVL), and its turn reflected (a
// reflection in a level plane takes a quaternion (x, y, z, w) to (-x, y, -z, w)). The image is a
// little dimmer and bluer than the thing, keeps the thing's motion class (so it lights and swells
// with it on the beat, and a flag's image flutters), and a light's image is a light, fainter and
// drawn out downward. Ground splats have no image unless they lie above out.gmin (dunes, the
// foothills). An image is left out where nobody could see it: when no wild stretch lies within
// reach of the thing along the line (the eye must be over water, and it sees a thing at most its
// own distance to either side), or, for low things with o.low, when the spot of the sheet their
// image would be seen in is dry.
//   out.mir   false switches the images off for a while        out.wild  a wild stretch is in reach
//   out.img   an `out` that draws only the image (for an image drawn coarser than its thing)
const SKY_IN = [0.66, 0.74, 0.84];
function mirrorOut(out, ctx, o = {}) {
  const wsd = worldSeed(ctx), reach = ctx.zFar + 300, iv = [], x0 = ctx.x0;
  for (let k = Math.floor((x0 - reach) / STRETCH); k <= Math.floor((x0 + ctx.length + reach) / STRETCH); k++) if (stretchKind(wsd, k) === 2) iv.push(k * STRETCH - 250, (k + 1) * STRETCH + 250);
  out.wild = iv.length > 0; out.mir = false; out.gmin = Infinity; out.img = null;
  if (!iv.length) return out;
  const image = (x, y, z, sx, sy, sz, r, g, b, a = 1, qx = 0, qy = 0, qz = 0, qw = 1, kind = KIND.OTHER, mv = 0) => {
    const h = y - LVL;
    if (h < 0.03) return false;
    const wx = x0 + x, D = -z;
    let seen = false;
    for (let i = 0; i < iv.length; i += 2) if (wx + D > iv[i] && wx - D < iv[i + 1]) { seen = true; break; }
    if (!seen) return false;
    if (o.low && h < 2.5 && floodAmount(wsd, wx, D * EYE_W / (EYE_W + h)) < 0.15 && floodAmount(wsd, wx, D) < 0.15) return false;
    if (kind === KIND.LIGHT && Math.max(r, g, b) >= 0.97) return out(x, LVL - h * 1.04, z, sx, sy * 1.5, sz, r, g, b, a * 0.6, -qx, qy, -qz, qw, KIND.LIGHT, mv);
    return out(x, LVL - h, z, sx, sy, sz, r * 0.74 + SKY_IN[0] * 0.1, g * 0.74 + SKY_IN[1] * 0.1, b * 0.74 + SKY_IN[2] * 0.1, a, -qx, qy, -qz, qw, kind === KIND.SURREAL ? KIND.SURREAL : KIND.OTHER, mv);
  };
  const wrap = (fn) => {
    fn.q = (x, y, z, sx, sy, sz, c, op, q, k) => fn(x, y, z, sx, sy, sz, c[0], c[1], c[2], op, q ? q[0] : 0, q ? q[1] : 0, q ? q[2] : 0, q ? q[3] : 1, k);
    fn.due = out.due; fn.left = out.left; fn.density = out.density; fn.detailK = out.detailK; fn.ctx = out.ctx;
    Object.defineProperty(fn, 'n', { get: () => out.n });
    Object.defineProperty(fn, 'limit', { get: () => out.limit, set: (v) => { out.limit = v; } });
    return fn;
  };
  const m = wrap((x, y, z, sx, sy, sz, r, g, b, a = 1, qx = 0, qy = 0, qz = 0, qw = 1, kind = KIND.OTHER, mv = 0) => {
    const kept = out(x, y, z, sx, sy, sz, r, g, b, a, qx, qy, qz, qw, kind, mv);
    if (kept && m.mir && (kind !== KIND.GROUND || y > m.gmin)) image(x, y, z, sx, sy, sz, r, g, b, a, qx, qy, qz, qw, kind, mv);
    return kept;
  });
  m.wild = true; m.mir = true; m.gmin = Infinity; m.img = wrap(image); m.raw = out;
  m.seen = (wx, D) => { for (let i = 0; i < iv.length; i += 2) if (wx + D > iv[i] && wx - D < iv[i + 1]) return true; return false; };
  return m;
}
// An `out` for the ground fill that turns the splats of flooded spots (VEIL, set by flatColor) into
// the water's veil: level at LVL, paper thin, and only as opaque as the bottom shows through the
// reflection at the angle the eye looks down at it (Schlick's Fresnel term for water). The fill's
// discs overlap `cover` deep, so a splat's own opacity is the veil's spread over about twice that
// many layers, less where a disc seen at a graze is drawn no thinner than a pixel.
function veilOut(out, cover) {
  const raw = out.raw || out;
  const v = (...a) => out(...a);
  v.q = (x, y, z, sx, sy, sz, c, op, q, kind) => {
    const fw = VEIL;
    VEIL = 0;
    if (fw <= 0.02) return out.q(x, y, z, sx, sy, sz, c, op, q, kind);
    const d = -z, sn = EYE_W / Math.hypot(EYE_W, d), m = 1 - sn, R = 0.02 + 0.98 * m * m * m * m * m;
    const pv = sz * sn * 1158 / d;                      // the disc's height on a 1080p screen, pixels
    const O = (1 - R) * (1 - R) * 0.8;                  // (squared: a picture, not a simulation; the mirror wins)
    const a = clamp(-Math.log(1 - O) / (2 * cover) * VEIL_K * (pv / Math.hypot(pv, 0.5)), 0.0015, 1);
    return raw(x, LVL + 0.01, z, sx, Math.min(sy, 0.02), sz, c[0], c[1], c[2], lerp(1, a, fw), 0, 0, 0, 1, kind);
  };
  v.due = out.due; v.left = out.left; v.density = out.density; v.detailK = out.detailK; v.ctx = out.ctx;
  Object.defineProperty(v, 'n', { get: () => out.n });
  Object.defineProperty(v, 'limit', { get: () => out.limit, set: (val) => { out.limit = val; } });
  return v;
}
// The sky's image: a curtain hanging below the sheet at the far edge of the far band, behind every
// other image. Out there the haze has taken three quarters of any colour, so it shows as the sky
// does at the horizon at any hour; its own colour deepens downward, as the sky does upward. Dry
// ground hides it; only the veil lets it through. Big soft splats: about 150 a chunk.
function* skyMirror(ctx, out) {
  const D = ctx.zFar * 1.032;
  let top = LVL - 1, h = 14;
  while (top > -2700) {
    const sy = h * 0.7, n = Math.max(3, Math.ceil(ctx.length / Math.max(420, h * 1.1)));
    const c = mix3([0.7, 0.77, 0.86], [0.03, 0.22, 0.76], smooth(-300, 2600, -top));
    for (let i = 0; i < n; i++) out(((i + 0.5) / n) * ctx.length, top - sy * 1.5, -D, (ctx.length / n) * 0.8, sy, 20, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.GROUND);
    top -= h * 0.9; h *= 1.45;
  }
  if (out.due()) yield;
}
// Glints: short pale strokes lying on the sheet where the wind ruffles it, thin lines drawn out
// along the line (so the train's speed does not smear them) that cross the images and break them
// a little. Each row of them is a chorus group by its distance, so on the hats and snares a
// different three rows of eight flash and lift: the water sparkles in bands.
function* glints(ctx, out, n) {
  const wsd = worldSeed(ctx), rng = ctx.rng, dn = Math.max(ctx.zNear, 10), k = Math.log(Math.min(ctx.zFar, 260) / dn);
  for (let i = 0; i < n; i++) {
    const d = dn * Math.exp(k * Math.pow(rng(), 1.5)), x = rng() * ctx.length, wx = ctx.x0 + x, u = rng(), v = rng();
    if (floodAmount(wsd, wx, d) < 0.7) continue;
    const ruf = noise2(wx / (80 + 0.6 * d), d / (5 + 0.07 * d), wsd + 227);
    if (u > 0.04 + 0.96 * smooth(0.55, 0.8, ruf)) continue;
    const len = (0.2 + 0.5 * v) * (0.5 + d / 40), row = Math.floor(d / (2.5 + 0.05 * d));
    out(x, LVL + 0.03, -d, len, 0.004, Math.max(0.02, 0.0009 * d), 0.8, 0.8, 0.79, 1, 0, 0, 0, 1, KIND.GROUND, chorus(row & 7));
    if (out.due()) yield;
  }
}
// A pool of lamplight on the ground: a flat faint light splat (a light keeps its colour at night,
// so this is the lit ground painted by hand).
function glowOn(ctx, out, x, d, rx, rz, col, a = 0.2) {
  out(x, groundY(ctx, x, d) + 0.07, -d, rx, 0.02, rz, col[0], col[1], col[2], a, 0, 0, 0, 1, KIND.LIGHT);
}
// A camp fire: a ring of stones and crossed logs, and after dark a flame of seven light splats, each
// a chorus group in order up the flame, so the lit run climbs it and the flame changes shape on the
// hats and snares; the ground round it glows.
function campFire(ctx, out, x, d, on, seed) {
  const y0 = groundY(ctx, x, d), rr = limb(0.07, d);
  for (let k = 0; k < 7; k++) { const a = (k / 7) * 6.283; out(x + Math.cos(a) * 0.55, y0 + 0.1, -(d + Math.sin(a) * 0.4), 0.16, 0.11, 0.14, 0.4, 0.37, 0.33, 1, 0, 0, 0, 1, KIND.ROCK, MOVE.STILL); }
  strut(out, x - 0.4, y0 + 0.08, -d, x + 0.35, y0 + 0.32, -(d + 0.1), rr, [0.2, 0.15, 0.11], 1, 1, KIND.OTHER);
  strut(out, x + 0.4, y0 + 0.08, -(d - 0.1), x - 0.3, y0 + 0.3, -d, rr, [0.16, 0.12, 0.09], 1, 1, KIND.OTHER);
  if (!on) return;
  for (let k = 0; k < 7; k++) {
    const t = k / 6, w = 0.3 * (1 - 0.75 * t), j = ((hashInts(seed, 77, k) & 255) / 255 - 0.5) * 0.22 * t;
    out(x + j, y0 + 0.28 + t * 1.05, -(d - 0.02 * k), w, 0.2 + 0.08 * t, w, 1, 0.5 + 0.38 * (1 - t), 0.12 + 0.2 * (1 - t), 0.95, 0, 0, 0, 1, KIND.LIGHT, chorus(k));
  }
  out(x, y0 + 0.7, -(d + 0.1), 1.3, 1.2, 0.6, 1, 0.55, 0.2, 0.14, 0, 0, 0, 1, KIND.LIGHT);
  glowOn(ctx, out, x, d - 0.4, 4.2, 2.2, [1, 0.62, 0.3], 0.22);
}
// The beat, split (see the biome object at the end of the file). Grove groups come in two pairs
// that are never lit together (0 and 2, 1 and 3): every kind of thing takes a pair and each one of
// it takes one of the two from its place in the world, so that neighbours alternate. Both pairs are
// in every view (the scrub uses both, by colour), so no two beats running look alike.
//   hw(wx, d, salt)  a 32-bit hash of a world position
//   gPair(pair, h)   grove group pair + 0 or 2 from bit 0 of h
//   cGroup(h)        one of the eight chorus groups (small things in rows and scatters)
const hw = (wx, d, salt) => hashInts(salt, Math.floor(wx * 4), Math.floor(d * 4));
const gPair = (pair, h) => grove((pair & 1) + 2 * (h & 1));
const cGroup = (h) => chorus((h >>> 3) & 7);
// How the three faces a passing train sees are lit: the west end (-x) in sun, the front a little
// less, the east end in shade (as kit house()), so a box reads as a box from either side.
function wallTone(nx, nz) { return 0.62 + 0.38 * Math.max(0, -nx) + 0.22 * Math.max(0, nz) - 0.06 * Math.max(0, nx); }

// A flat rectangle: corner o (splat space), unit vectors e, f along its sides U and V metres long,
// splats about s apart (overlapping: centres 1.4 radii apart). colorAt(u, v) -> colour or null for
// a hole; a colour with a 4th element true is a light.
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
// A closed box standing on the ground: centre of its base (x, yb, d) (chunk-local x), length L
// along the ground direction (ex, ed) (in x and distance), width Wd across, height Hh. Every face
// that can turn towards the line is drawn (the far long side never does), and the top.
//   o: { top (colour, or false), colorAt(face, u, v, col) -> colour (faces: 0 near side, 1 far side,
//        2 back end, 3 front end, 4 top) }
function* box(out, x, yb, d, ex, ed, L, Wd, Hh, col, s, kind, rng, o = {}) {
  const fx = -ed, fd = ex;                       // across, in (x, d): points away from the line when ex > 0
  const P = (a, b, h) => [x + ex * a + fx * b, yb + h, -(d + ed * a + fd * b)];
  const faces = [
    [P(-L / 2, -Wd / 2, 0), [ex, 0, -ed], L, [-fx, fd]],
    [P(-L / 2, Wd / 2, 0), [ex, 0, -ed], L, [fx, -fd]],
    [P(-L / 2, -Wd / 2, 0), [fx, 0, -fd], Wd, [-ex, ed]],
    [P(L / 2, -Wd / 2, 0), [fx, 0, -fd], Wd, [ex, -ed]],
  ];
  for (let k = 0; k < 4; k++) {
    const [org, e, U, nrm] = faces[k];
    if (nrm[1] < -0.35) continue;                 // turned right away from the line: never seen
    const cc = mul3(col, wallTone(nrm[0], nrm[1]));
    yield* panel(out, org, e, [0, 1, 0], U, Hh, s, o.colorAt ? (u, v) => o.colorAt(k, u, v, cc) : () => cc, kind, rng);
  }
  if (o.top !== false) {
    const tc = o.top || mul3(col, 1.08);
    yield* panel(out, P(-L / 2, -Wd / 2, Hh), [ex, 0, -ed], [fx, 0, -fd], L, Wd, s, o.colorAt ? (u, v) => o.colorAt(4, u, v, tc) : () => tc, kind, rng);
  }
}
// The surface of a cylinder from A to B (splat-space points) of radius R, splats about s apart,
// lying on the surface and shaded by its normal; the half turned away from the line is left out.
// o: { caps (draw the end discs), capCol, rib (period in metres of darker bands) }
function* tube(out, A, B, R, col, s, kind, rng, o = {}) {
  const dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], len = Math.hypot(dx, dy, dz) || 1e-6;
  const ax = [dx / len, dy / len, dz / len];
  // u1: across the axis and level (or along x for an upright tube), u2 completes the frame
  let u1 = Math.abs(ax[1]) > 0.9 ? [1, 0, 0] : [-ax[2], 0, ax[0]];
  const l1 = Math.hypot(u1[0], u1[1], u1[2]) || 1; u1 = [u1[0] / l1, u1[1] / l1, u1[2] / l1];
  const u2 = [ax[1] * u1[2] - ax[2] * u1[1], ax[2] * u1[0] - ax[0] * u1[2], ax[0] * u1[1] - ax[1] * u1[0]];
  const na = clamp(Math.round((2 * Math.PI * R) / s), 6, 40), nl = Math.max(1, Math.round(len / s));
  const arc = (2 * Math.PI * R) / na;
  for (let j = 0; j < nl; j++) {
    const t = (j + 0.5) / nl;
    const rib = o.rib ? (Math.floor((t * len) / o.rib) % 2 ? 0.9 : 1.03) : 1;
    for (let i = 0; i < na; i++) {
      const a = ((i + 0.5) / na) * 2 * Math.PI;
      const ca = Math.cos(a), sa = Math.sin(a);
      const n = [ca * u1[0] + sa * u2[0], ca * u1[1] + sa * u2[1], ca * u1[2] + sa * u2[2]];
      if (n[2] < -0.6) continue;
      const tg = [-sa * u1[0] + ca * u2[0], -sa * u1[1] + ca * u2[1], -sa * u1[2] + ca * u2[2]];
      const q = quatBasis(ax[0], ax[1], ax[2], tg[0], tg[1], tg[2]);
      const c = jitter(mul3(shade(col, n[0], n[1], n[2], 0.55, 0.55), rib), rng, 0.04);
      out(A[0] + dx * t + n[0] * R, A[1] + dy * t + n[1] * R, A[2] + dz * t + n[2] * R, (len / nl) * 0.72, arc * 0.72, Math.max(0.02, Math.min(arc, len / nl) * 0.15),
        c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], kind);
    }
    if (out.due()) yield;
  }
  if (o.caps) {
    const cc = o.capCol || mul3(col, 0.8);
    const q = quatBasis(u1[0], u1[1], u1[2], u2[0], u2[1], u2[2]);
    for (const [P, sg] of [[A, -1], [B, 1]]) {
      if (ax[2] * sg < -0.6) continue;
      const c = shade(cc, ax[0] * sg, ax[1] * sg, ax[2] * sg, 0.6, 0.45);
      out(P[0], P[1], P[2], R, R, Math.max(0.03, R * 0.08), c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], kind);
    }
  }
}

// A cone (a salt pile, a sinter mound, a pyramid roof): base centre (x, y0, z), radius R, height H.
function* cone(out, x, y0, z, R, H, col, s, kind, rng, o = {}) {
  const L = Math.hypot(R, H);
  const nh = Math.max(2, Math.round(L / s));
  for (let j = 0; j < nh; j++) {
    const t = (j + 0.5) / nh, r = R * (1 - t), y = y0 + H * t;
    const na = clamp(Math.round((2 * Math.PI * r) / s), 3, 48);
    for (let i = 0; i < na; i++) {
      const a = ((i + 0.5 + (j % 2) * 0.5) / na) * 2 * Math.PI, ca = Math.cos(a), sa = Math.sin(a);
      const n = [(ca * H) / L, R / L, (sa * H) / L];
      if (n[2] < -0.55) continue;
      const q = quatBasis(-sa, 0, ca, -ca * R / L, H / L, -sa * R / L);
      let c = shade(col, n[0], n[1], n[2], o.amb || 0.58, o.sun || 0.55);
      if (o.foot && t < o.foot) c = mix3(c, o.footCol, 1 - t / o.foot);
      c = jitter(c, rng, 0.04);
      out(x + ca * r, y, z + sa * r, ((2 * Math.PI * r) / na) * 0.72 + s * 0.15, (L / nh) * 0.72, s * 0.12, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], kind);
    }
    if (out.due()) yield;
  }
}
// A wheel seen from the side: a dark tyre disc with a paler hub, facing along (nx, nz) in x-z.
function wheel(out, x, y, z, R, nx, nz, kind, tyre = [0.1, 0.09, 0.09], hub = [0.42, 0.4, 0.37]) {
  ell(out, x, y, z, R, R, R * 0.28, -nz, 0, nx, tyre, kind);
  ell(out, x + nx * R * 0.15, y, z + nz * R * 0.15, R * 0.45, R * 0.45, R * 0.12, -nz, 0, nx, hub, kind);
}
// A shadow on the salt: a flat dark disc a little above the ground, thrown away from the sun.
function shadowDisc(ctx, out, x, d, rx, rz, rng, k = 0.62, ang = 0) {
  const c = mul3(flatColor(ctx, ctx.x0 + x, d, rng, { noCells: true }), k);
  if (VEIL > 0.3) return;                      // none on the water: the thing's image lies there
  const q = quatYaw(ang);
  out(x + rx * 0.25, groundY(ctx, x, d) + Math.min(0.25, lift(d) * 0.4), -(d + rz * 0.2), rx, 0.01, rz, c[0], c[1], c[2], 0.8, q[0], q[1], q[2], q[3], KIND.GROUND);
}

// ---------------------------------------------------------------------------------------------
// Small props
// ---------------------------------------------------------------------------------------------
const STRAW = [[0.68, 0.6, 0.36], [0.62, 0.52, 0.3], [0.72, 0.66, 0.44]];   // the steppe's bunch grass
const SHRUBS = [[0.4, 0.4, 0.28], [0.5, 0.49, 0.39], [0.52, 0.46, 0.34], [0.36, 0.37, 0.26], [0.58, 0.55, 0.46], [0.46, 0.4, 0.3]];

// A low dry bush with a shadow on the ground (shadows fall away from the sun: +x and back).
// mv: its grove tag (every splat of the bush but its shadow).
function* shrub(ctx, out, x, d, w, h, rng, nSp, col, mv = 0) {
  const y0 = groundY(ctx, x, d);
  const sh = mul3(flatColor(ctx, ctx.x0 + x, d, rng, { noCells: true }), 0.7);
  if (VEIL <= 0.3) out(x + w * 0.4, y0 + lift(d) * 0.5, -(d + w * 0.15), w * 0.75, 0.005, w * 0.5, sh[0], sh[1], sh[2], 0.7, 0, 0, 0, 1, KIND.GROUND);
  for (let i = 0; i < nSp; i++) {
    const a = rng() * 6.28, rr = nSp > 1 ? Math.sqrt(rng()) * w * 0.3 : 0;
    const c = shade(jitter(col, rng, 0.1), 0, 0.8, 0.5, 0.6, 0.5);
    const s = nSp > 1 ? w * 0.36 : w * 0.5;
    out(x + Math.cos(a) * rr, y0 + h * (0.35 + 0.3 * rng()) * (nSp > 1 ? 1 : 0.8), -(d + Math.sin(a) * rr * 0.6), s, h * 0.42, s * 0.85, c[0], c[1], c[2], 0.97, 0, 0, 0, 1, KIND.HEDGE, mv);
  }
  if (out.due()) yield;
}

// A tussock of the steppe's bunch grass: a dark heart at the root and a fan of thin blades leaning
// out from it, the outer ones furthest, pale on the sunny side. (It was a shrub() of four to six
// round splats: a soft straw ball.) The blades sway with the music (MOVE.SWAY), bending from the
// root; far off there are fewer and thicker ones.
function* tussock(ctx, out, x, d, w, h, rng, col) {
  const y0 = groundY(ctx, x, d);
  const sh = mul3(flatColor(ctx, ctx.x0 + x, d, rng, { noCells: true }), 0.7);
  if (VEIL <= 0.3) out(x + w * 0.4, y0 + lift(d) * 0.5, -(d + w * 0.15), w * 0.7, 0.005, w * 0.45, sh[0], sh[1], sh[2], 0.7, 0, 0, 0, 1, KIND.GROUND);
  out(x, y0 + h * 0.2, -d, w * 0.3, h * 0.22, w * 0.26, col[0] * 0.5, col[1] * 0.5, col[2] * 0.45, 1, 0, 0, 0, 1, KIND.HEDGE);
  const nb = d < 32 ? 10 : d < 90 ? 7 : 4, rr = Math.max(0.03, 0.0011 * d) * (nb < 7 ? 1.5 : 1);
  for (let i = 0; i < nb; i++) {
    const lean = ((i + 0.5) / nb - 0.5) * 1.7 + (rng() - 0.5) * 0.25, len = h * (0.85 + 0.6 * rng()) * (1 - 0.25 * Math.abs(lean)), dz = (rng() - 0.5) * w * 0.4;
    const c = mul3(col, (lean < 0 ? 1.1 : 0.82) * (0.9 + 0.2 * rng())), bx = x + Math.sin(lean) * w * 0.12;
    swayStrut(out, bx, y0 + 0.04, -(d + dz), bx + Math.sin(lean) * len, y0 + Math.cos(lean) * len, -(d + dz), rr, c, 2, y0, KIND.HEDGE);
  }
  if (out.due()) yield;
}

// A tumbleweed: a dense ball of twigs, a dark core and a ring of paler splats round it.
function* tumbleweed(ctx, out0, x, d, r, rng) {
  const out = withMove(out0, cGroup(hw(ctx.x0 + x, d, 41)));    // a small thing: a chorus group
  const y0 = groundY(ctx, x, d), c = [0.6, 0.5, 0.34];
  out(x, y0 + r * 0.9, -d, r * 0.75, r * 0.68, r * 0.75, c[0] * 0.6, c[1] * 0.6, c[2] * 0.6, 1, 0, 0, 0, 1, KIND.OTHER);
  const n = 16;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + rng() * 0.3, e = (rng() - 0.3) * 1.2;
    const ux = Math.cos(a) * Math.cos(e), uy = Math.sin(e), uz = Math.abs(Math.sin(a)) * Math.cos(e);
    const k = jitter(shade(c, ux, uy, uz, 0.6, 0.5), rng, 0.12);
    out(x + ux * r * 0.7, y0 + r * 0.9 + uy * r * 0.65, -(d - uz * r * 0.7), r * 0.42, r * 0.3, r * 0.42, k[0], k[1], k[2], 1, 0, 0, 0, 1, KIND.OTHER);
  }
  shadowDisc(ctx, out, x, d, r * 1.1, r * 0.6, rng, 0.7);
  if (out.due()) yield;
}

// A telegraph pole: weathered timber, a lean, one or two cross-arms with glass insulators.
// Tagged MAST so the trackside rule (nothing but masts, wires and trees above 1.6 m near the line)
// holds. x, d chunk-local. opts: { height, lean, arms, rng, tilt, color }
// The trunk is a bundle of three thin struts rather than one fat one, so its edges stay crisp; the
// arms are struts with the insulators sitting on them (dunes.js hangs its wires from the same
// heights: arm at H - 0.45, insulators 0.14 above it, 0.6 either side).
export function* telegraphPole(ctx, out, x, d, opts = {}) {
  const rng = opts.rng || ctx.rng;
  const H = opts.height || 7;
  const lean = opts.lean || 0;
  const y0 = groundY(ctx, x, d) - 0.3;
  const col = opts.color || [0.4, 0.32, 0.24];
  const c0 = jitter(col, rng, 0.08);
  const top = (dx, dz, k) => [x + lean * H + dx * k, y0 + H, -(d + dz * k)];
  for (const [dx, dz, t] of [[0, 0, 1], [-0.07, 0.03, 1.12], [0.07, -0.02, 0.78]]) {
    strut(out, x + dx, y0, -(d + dz), ...top(dx, dz, 0.7), 0.075, mul3(c0, t), 5, 1, KIND.MAST);
  }
  const arms = opts.arms != null ? opts.arms : 2;
  const tilt = opts.tilt || 0;
  for (let a = 0; a < arms; a++) {
    const ay = y0 + H - 0.45 - a * 0.85, ax = x + lean * (ay - y0);
    const c = mul3(c0, 0.92);
    strut(out, ax, ay - tilt * 0.85, -(d - 0.85), ax, ay + tilt * 0.85, -(d + 0.85), 0.06, c, 4, 1, KIND.MAST);
    strut(out, ax + 0.02, ay - 0.08 - tilt * 0.85, -(d - 0.8), ax + 0.02, ay - 0.08 + tilt * 0.85, -(d + 0.8), 0.045, mul3(c, 0.7), 4, 1, KIND.MAST);
    for (const dd of [-0.6, 0.6]) {
      out(ax, ay + 0.1 + tilt * dd, -(d + dd), 0.045, 0.07, 0.045, 0.5, 0.66, 0.62, 1, 0, 0, 0, 1, KIND.MAST);
      out(ax, ay + 0.17 + tilt * dd, -(d + dd), 0.06, 0.03, 0.06, 0.62, 0.76, 0.7, 1, 0, 0, 0, 1, KIND.MAST);
    }
  }
  if (out.due()) yield;
}

// The old pole line beside the track: one pole every beat of world x, 2 cross-arms, 4 wires.
function* poleLine(ctx, out, d, o = {}) {
  const beat = ctx.beatMetres || 56;
  const wsd = worldSeed(ctx);
  const H = o.height || 7.2;
  const first = Math.ceil(ctx.x0 / beat), last = Math.floor((ctx.x0 + ctx.length) / beat);
  for (let k = first; k <= last; k++) {
    const h = hashInts(wsd, 71, k) / 4294967296;
    // each pole has its own character: a lean, a crooked arm, now and then a missing arm
    yield* telegraphPole(ctx, out, k * beat - ctx.x0, d, {
      height: H * (0.96 + 0.08 * h), lean: (h - 0.5) * 0.07, tilt: ((hashInts(wsd, 72, k) & 255) / 255 - 0.5) * (h > 0.85 ? 0.7 : 0.1),
      arms: h < 0.1 ? 1 : 2, rng: worldRng(ctx, 73, k),
    });
  }
  const ys = [H - 0.45, H - 1.3];
  const list = [];
  for (const y of ys) for (const dd of [-0.6, 0.6]) list.push({ d: d + dd, y: y + 0.2, sag: 0.9 + (y === ys[0] ? 0 : 0.05), r: 0.013, color: [0.16, 0.15, 0.14] });
  yield* wires(ctx, out, beat, list, { step: 0.4 / Math.min(1, Math.sqrt(out.density)) });
}

// Concrete mile marker: a white post with a dark band and a number plate, a solid box.
function* mileMarker(ctx, out, x, d) {
  const y0 = groundY(ctx, x, d) - 0.05, s = 0.07, r = makeRng(hashInts(Math.floor((ctx.x0 + x) * 10), 5));
  yield* box(out, x, y0, d, 1, 0, 0.26, 0.22, 1.05, [0.78, 0.77, 0.73], s, KIND.OTHER, r, {
    colorAt: (f, u, v, c) => (v > 0.78 && v < 0.9 ? [0.12, 0.12, 0.12] : c),
  });
  yield* panel(out, [x - 0.17, y0 + 0.42, -(d - 0.12)], [1, 0, 0], [0, 1, 0], 0.34, 0.26, 0.06, (u, v) => (Math.abs(u - 0.17) < 0.06 && v > 0.05 && v < 0.21 ? [0.78, 0.78, 0.76] : [0.16, 0.2, 0.18]), KIND.OTHER, r);
}
// A rusted sign on a post: a board with an edge and a back, so it stays a sign from either side.
function* rustSign(ctx, out, x, d, rng) {
  const y0 = groundY(ctx, x, d);
  strut(out, x, y0 - 0.1, -d, x, y0 + 2.3, -d, 0.045, [0.32, 0.28, 0.24], 3, 1, KIND.OTHER);
  const c = jitter([0.52, 0.3, 0.17], rng, 0.1), W = 1.0, H = 0.7, z = -(d - 0.06);
  yield* panel(out, [x - W / 2, y0 + 1.65, z], [1, 0, 0], [0, 1, 0], W, H, 0.08,
    (u, v) => (u < 0.06 || u > W - 0.06 || v < 0.06 || v > H - 0.06 ? mul3(c, 0.6) : Math.abs(v - 0.38) < 0.07 && u > 0.18 && u < 0.82 ? [0.66, 0.6, 0.5] : jitter(c, rng, 0.08)), KIND.OTHER, rng);
  yield* panel(out, [x - W / 2, y0 + 1.65, z - 0.04], [1, 0, 0], [0, 1, 0], W, H, 0.12, () => mul3(c, 0.55), KIND.OTHER, rng);
}
// Stack of bleached sleepers: each one a 2.6 m strut, laid in crossing courses.
function* sleeperStack(ctx, out, x, d, rng) {
  const y0 = groundY(ctx, x, d);
  const rows = 5 + Math.floor(rng() * 3);
  for (let r = 0; r < rows; r++) {
    const y = y0 + 0.12 + r * 0.2;
    for (let c = 0; c < 4; c++) {
      const col = jitter([0.54, 0.49, 0.41], rng, 0.1);
      if (r % 2 === 0) { const dz = (c - 1.5) * 0.62; strut(out, x - 1.3, y, -(d + dz), x + 1.3, y, -(d + dz), 0.1, col, 3, 1, KIND.OTHER); }
      else { const dx = (c - 1.5) * 0.72; strut(out, x + dx, y, -(d - 1.0), x + dx, y, -(d + 1.0), 0.1, mul3(col, 0.9), 2, 1, KIND.OTHER); }
    }
  }
  if (out.due()) yield;
}

// ---------------------------------------------------------------------------------------------
// Landmarks of the near band: water tower, windmill, shack, car, siding
// ---------------------------------------------------------------------------------------------

// A body of revolution seen from the camera side only: radius profile r(t), t 0..1 up its height.
function* lathe(ctx, out, x, y0, d, H, rad, col, o = {}) {
  const rng = o.rng || ctx.rng;
  const p = Math.max(0.12, detail(out, d, o.k || 1.6));
  const Rm = Math.max(rad(0), rad(0.5), rad(1));
  // o.full draws it all the way round, for things the train passes close enough to see behind
  const turn = o.full ? 2 * Math.PI : Math.PI;
  const nh = clamp(Math.round(H / p), 3, 60), na = clamp(Math.round(turn * Rm / p), o.full ? 8 : 4, o.full ? 64 : 40);
  for (let j = 0; j < nh; j++) {
    const t = (j + 0.5) / nh, R = rad(t);
    if (R < 0.02) continue;
    const ribs = o.ribs ? (Math.floor(t * H / 0.55) % 2 ? 0.93 : 1.04) : 1;
    for (let i = 0; i < na; i++) {
      const a = ((i + 0.5) / na - 0.5) * turn;
      const c = jitter(mul3(shade(col, Math.sin(a), 0.1, Math.cos(a), 0.55, 0.55), ribs), rng, 0.07);
      const arc = turn * R / na;
      out(x + R * Math.sin(a), y0 + t * H, -(d - R * Math.cos(a)), Math.max(arc, 0.05) * 0.75, H / nh * 0.62, Math.max(arc, 0.05) * 0.75, c[0], c[1], c[2], 1, 0, 0, 0, 1, o.kind != null ? o.kind : KIND.BUILDING);
    }
    if (out.due()) yield;
  }
}

// The two tall things on the flat are open frames, so both are drawn the way the pinewood pylon is:
// every member a thin strut lying along the member, its thickness taken from the distance, with
// bracing on all four faces. (Stacked round blobs and rows of beads turned to fuzz on a real GPU.)
const frameR = (d, k = 1) => Math.max(0.055, 0.00065 * d) * k;

// Water tower: a wooden tank with iron hoops and a conical roof on four splayed, cross-braced legs,
// with a ladder and a spout. wrong (0..1) makes it a little off: used by the logic dial's repeats.
export function* waterTower(ctx, out, x, d, rng, wrong = 0, scale = 1) {
  const y0 = groundY(ctx, x, d) - 0.2;
  const legH = (8.5 + 2.2 * wrong) * scale, R = (2.5 + 0.35 * wrong) * scale, TH = 3.6 * scale;
  const wood = [0.36, 0.28, 0.21];
  const tankCol = mix3([0.55, 0.42, 0.32], [0.42, 0.55, 0.62], wrong * 0.7);
  const r = frameR(d, 1.25 * scale);
  const tone = (k) => mul3(wood, k);
  // corners: sx, sd (-1 = towards the track), light. A very wrong tower stands on three legs.
  const C = [[-1, -1, 1.12], [1, -1, 0.92], [1, 1, 0.7], [-1, 1, 0.88]].slice(0, wrong > 0.85 ? 3 : 4);
  const foot = 2.7 * scale, top = 1.9 * scale;
  const at = (c, t) => { const hw = foot + (top - foot) * t; return [x + c[0] * hw + wrong * 0.035 * t * legH, y0 + t * legH, -(d + c[1] * hw)]; };
  for (const c of C) strut(out, ...at(c, 0), ...at(c, 1), r, tone(c[2]), 7, 1, KIND.BUILDING);
  const tiers = [0.04, 0.37, 0.69, 0.98];
  for (let f = 0; f < C.length; f++) {
    const a = C[f], b = C[(f + 1) % C.length], k = (a[2] + b[2]) * 0.47;
    for (let i = 0; i + 1 < tiers.length; i++) {
      strut(out, ...at(a, tiers[i + 1]), ...at(b, tiers[i + 1]), r * 0.75, tone(k), 3, 1, KIND.BUILDING);
      strut(out, ...at(a, tiers[i]), ...at(b, tiers[i + 1]), r * 0.55, tone(k * 0.95), 4, 1, KIND.BUILDING);
      strut(out, ...at(b, tiers[i]), ...at(a, tiers[i + 1]), r * 0.55, tone(k * 0.95), 4, 1, KIND.BUILDING);
    }
  }
  if (out.due()) yield;
  const ty = y0 + legH + wrong * 1.4;    // the wrong one floats a little above its legs
  // the deck the tank sits on, the tank all the way round, its hoops, the roof and a finial
  out(x, ty - 0.12, -d, R * 0.62, 0.09 * scale, R * 0.62, wood[0] * 0.7, wood[1] * 0.7, wood[2] * 0.7, 1, 0, 0, 0, 1, KIND.BUILDING);
  yield* lathe(ctx, out, x, ty, d, TH, () => R, tankCol, { rng, ribs: true, full: true, k: 1.2 });
  for (const f of [0.14, 0.5, 0.86]) {
    const n = 18;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * 2 * Math.PI, a1 = ((i + 1) / n) * 2 * Math.PI, Rh = R * 1.015;
      strut(out, x + Rh * Math.sin(a0), ty + f * TH, -(d - Rh * Math.cos(a0)), x + Rh * Math.sin(a1), ty + f * TH, -(d - Rh * Math.cos(a1)), r * 0.5, [0.2, 0.17, 0.15], 1, 1, KIND.BUILDING);
    }
  }
  yield* lathe(ctx, out, x, ty + TH, d, 1.5 * scale, (t) => R * (1 - t) * 1.08, mul3(tankCol, 0.72), { rng, full: true, k: 1.2 });
  strut(out, x, ty + TH + 1.4 * scale, -d, x, ty + TH + 2.3 * scale, -d, r * 0.6, [0.2, 0.17, 0.15], 1, 1, KIND.BUILDING);
  // ladder up the near left leg, and the spout hanging out towards the track
  const la = at(C[0], 0), lb = at(C[0], 1);
  for (const o of [-0.22, 0.22]) strut(out, la[0] + o - 0.5, la[1], la[2] + 0.25, lb[0] + o - 0.3, ty + 0.4, lb[2] + 0.25, r * 0.4, tone(1.15), 6, 1, KIND.BUILDING);
  strut(out, x + R * 0.5, ty + 0.3, -(d - R), x + R * 0.9, ty - 2.2 * scale, -(d - R - 2.4 * scale), r * 0.9, [0.24, 0.2, 0.17], 3, 1, KIND.BUILDING);
  if (out.due()) yield;
}

// Windmill pump: a braced steel lattice tower, a many-bladed wheel inside two rims turned a little
// away from the window so it reads as a wheel, a tail boom with its vane, and a stock tank.
function* windmill(ctx, out, x, d, rng) {
  const y0 = groundY(ctx, x, d) - 0.1;
  const H = 10 + 2 * rng();
  const steel = [0.33, 0.3, 0.28];
  const r = frameR(d);
  const tone = (k) => mul3(steel, k);
  const C = [[-1, -1, 1.12], [1, -1, 0.92], [1, 1, 0.7], [-1, 1, 0.88]];
  const foot = 1.35, top = 0.2;
  const at = (c, t) => { const hw = foot + (top - foot) * t; return [x + c[0] * hw, y0 + t * H, -(d + c[1] * hw)]; };
  for (const c of C) strut(out, ...at(c, 0), ...at(c, 1), r, tone(c[2]), 8, 1, KIND.BUILDING);
  const tiers = [0.03, 0.27, 0.48, 0.66, 0.82, 0.96];
  for (let f = 0; f < 4; f++) {
    const a = C[f], b = C[(f + 1) % 4], k = (a[2] + b[2]) * 0.47;
    for (let i = 0; i + 1 < tiers.length; i++) {
      strut(out, ...at(a, tiers[i + 1]), ...at(b, tiers[i + 1]), r * 0.6, tone(k), 2, 1, KIND.BUILDING);
      if ((i + f) % 2) strut(out, ...at(a, tiers[i]), ...at(b, tiers[i + 1]), r * 0.5, tone(k), 3, 1, KIND.BUILDING);
      else strut(out, ...at(b, tiers[i]), ...at(a, tiers[i + 1]), r * 0.5, tone(k), 3, 1, KIND.BUILDING);
    }
  }
  if (out.due()) yield;
  // The wheel faces the window and turns (MOVE.SPIN_FAST): sixteen sails between a hub and two rims.
  const R = 2.1, hy = y0 + H + 0.35;
  const n = [0.78, 0, 0.62];                                  // the way the tail boom trails
  const cx = x, cz = -d + 0.7;
  const P = (th, rho) => [cx + rho * Math.cos(th), hy + rho * Math.sin(th), cz];
  const blades = 16;
  for (let b = 0; b < blades; b++) {
    const th = (b / blades) * Math.PI * 2 + 0.2;
    const c = jitter([0.6, 0.58, 0.54], rng, 0.1);
    blade(out, cx, hy, cz, R * 0.97, th, Math.max(r * 1.1, 0.09), Math.max(r * 1.8, 0.13), c, 2, KIND.OTHER, MOVE.SPIN_FAST);   // a sail: wider at the tip
  }
  for (const [rho, k] of [[R, 0.6], [R * 0.45, 0.5]]) {
    const seg = rho > 1 ? 24 : 14;
    for (let i = 0; i < seg; i++) strut(out, ...P((i / seg) * 2 * Math.PI, rho), ...P(((i + 1) / seg) * 2 * Math.PI, rho), r * k, tone(1.2), 1, 1, KIND.BUILDING);
  }
  out(cx, hy, cz, 0.16, 0.16, 0.16, steel[0] * 0.8, steel[1] * 0.8, steel[2] * 0.8, 1, 0, 0, 0, 1, KIND.BUILDING);   // hub
  // tail boom downwind of the tower head, and the vane: a flat sheet in the plane of boom and sky
  const tb = [x - n[0] * 3.1, hy, -d - n[2] * 3.1];
  strut(out, x, hy, -d, tb[0], tb[1], tb[2], r * 0.8, tone(1), 3, 1, KIND.BUILDING);
  const q = quatXTo(-n[0], 0, -n[2]);
  out(tb[0], hy + 0.05, tb[2], 0.42, 0.36, 0.035, 0.6, 0.47, 0.33, 1, q[0], q[1], q[2], q[3], KIND.BUILDING);
  // the pump rod down the middle, the pipe to the stock tank and the tank itself
  strut(out, x, y0 + 0.2, -d, x, hy, -d, r * 0.45, tone(0.8), 4, 1, KIND.BUILDING);
  strut(out, x + 0.6, y0 + 0.5, -(d + 0.4), x + 3.6, y0 + 0.9, -(d + 1.6), r * 0.7, tone(0.9), 2, 1, KIND.BUILDING);
  yield* lathe(ctx, out, x + 4.6, y0, d + 2, 1.3, () => 1.5, [0.5, 0.4, 0.32], { rng, ribs: true, full: true, k: 1.2 });
}

function* shack(ctx, out, x, d, rng, night) {
  const wall = jitter([0.5, 0.44, 0.36], rng, 0.08);
  yield* house(ctx, out, x, d, { w: 6.5, depth: 4.5, h: 2.7, roofH: 0.8, wall, roof: [0.46, 0.34, 0.28], windows: true, chimney: false, windowColor: [0.16, 0.15, 0.14], rng, yaw: (rng() - 0.5) * 0.3 });
  yield* house(ctx, out, x + 8.5, d + 3, { w: 3.4, depth: 2.6, h: 2.1, roofH: 0.4, wall: mul3(wall, 0.9), roof: [0.5, 0.5, 0.48], windows: false, chimney: false, rng });
  if (night) yield* lamp(ctx, out, x - 1.2, groundY(ctx, x, d) + 1.5, d - 2.3, [1, 0.82, 0.5], { size: 0.1, chase: false });
}

// A wrecked car, abandoned on the flat: rusted, windowless, sunk on its rims.
function* oldCar(ctx, out, x, d, rng) {
  const y0 = groundY(ctx, x, d), s = sOf(out, d, 0.6);
  shadowDisc(ctx, out, x + 0.4, d + 0.4, 2.8, 1.3, rng, 0.62);
  yield* car(out, x, y0, d, rng() < 0.5 ? 1 : -1, rng, s, { wreck: true, col: jitter([0.5, 0.3, 0.2], rng, 0.1), pickup: rng() < 0.35 });
}

// Siding: a spur of rails on sleepers beyond the cess, a few box wagons standing on their bogies.
function* siding(ctx, out, x, d, len, rng) {
  const y0 = groundY(ctx, x, d);
  for (const dd of [-0.72, 0.72]) strut(out, x, y0 + 0.17, -(d + dd), x + len, y0 + 0.17, -(d + dd), 0.05, [0.3, 0.27, 0.25], Math.ceil(len / 6), 1, KIND.OTHER);
  for (let u = 0.4; u < len; u += 1.2) strut(out, x + u, y0 + 0.07, -(d - 1.25), x + u, y0 + 0.07, -(d + 1.25), 0.1, jitter([0.42, 0.37, 0.32], rng, 0.1), 1, 1, KIND.OTHER);
  if (out.due()) yield;
  const s = Math.max(0.3, sOf(out, d, 1.6));      // close to the line and blurred in motion: coarse is enough
  let cx = 6;
  while (cx < len - 12) {
    if (rng() < 0.75) {
      const wall = [[0.5, 0.26, 0.2], [0.46, 0.4, 0.34], [0.42, 0.3, 0.22], [0.56, 0.5, 0.4]][Math.floor(rng() * 4)];
      yield* boxWagon(withMove(out, gPair(0, Math.floor(cx / 13.5))), x + cx + 6, y0 + 0.24, d, jitter(wall, rng, 0.06), rng, s);   // wagons in turns
    }
    cx += 13.5;
  }
}


// ---------------------------------------------------------------------------------------------
// Mesas, buttes, domes and ranges
// ---------------------------------------------------------------------------------------------

// A flat-topped mesa standing on the terrain: stacked horizontal strata bands, an irregular
// outline, shaded cliff faces and a scree skirt. Built from the camera-facing front face plus the
// two ends (seen as the train passes). With float:true it hangs in the air with its scree tapering
// to a point beneath (level 1).
//   x, d  chunk-local centre of the front face base; opts: { w, h, dep, rng, seed, pitch (splat
//   spacing), maxN, tint, tintAmt, float, lift, skirt (scree fraction of h), kind, move }
// A floating mesa is tagged MOVE.SOLID (unless o.move says otherwise): hanging alone against the
// sky it has nothing behind it, and the dreamlike level's scatter would leave a cloud of specks.
// Its underside is a closed tapering mass (rows of rounded-rectangle rings, each narrower and
// shallower than the one above, down to a point), so it reads as hanging rock from every angle
// of a pass and from below; the cliff ends start where the underside does.
export function* mesa(ctx, out, x, d, o = {}) {
  const rng = o.rng || ctx.rng;
  const w = o.w || 200, h = o.h || 80, dep = o.dep || w * 0.5;
  const sd = o.seed != null ? o.seed : Math.floor(rng() * 1e6);
  const flo = !!o.float;
  const mv = o.move != null ? o.move : (flo ? MOVE.SOLID : 0);
  if (mv) out = withMove(out, mv);
  const hs = h * (o.skirt != null ? o.skirt : (flo ? 0.5 : 0.3));
  let p = o.pitch || Math.max(detail(out, d, 2.3), 0.3);
  const area = flo
    ? (w + dep * 0.7) * (h - hs) + 0.95 * (w + dep) * Math.hypot(hs, w * 0.25)
    : (w + hs * 1.7) * h + dep * h * 0.7;
  if (flo) p *= 0.75;
  p = Math.max(p, Math.sqrt(area / (o.maxN || 6000 * out.density)));
  const y0 = groundY(ctx, x, d) + (flo ? (o.lift || 100) : -0.3 * Math.min(1, h / 40));
  const kind = o.kind != null ? o.kind : KIND.ROCK;
  const tint = o.tint, tintAmt = o.tintAmt || 0;
  // strata: bands from the cliff base to the top
  const bands = [];
  {
    let yy = hs, bi = Math.floor(rng() * STRATA.length);
    while (yy < h) {
      const th = Math.max(p * 1.5, (h - hs) * (0.05 + 0.1 * rng()));
      bi = (bi + 1 + Math.floor(rng() * (STRATA.length - 1))) % STRATA.length;
      bands.push({ y0: yy, y1: Math.min(h, yy + th), c: jitter(STRATA[bi], rng, 0.05), ledge: rng() < 0.4, inset: (rng() - 0.55) * 0.09 });
      yy += th;
    }
    if (!bands.length) bands.push({ y0: hs, y1: h, c: STRATA[0], ledge: false });
  }
  const bandAt = (y) => { for (const b of bands) if (y < b.y1) return b; return bands[bands.length - 1]; };
  const halfW = (y) => {
    if (y < hs) {
      const f = (hs - y) / hs;
      return flo ? (w / 2) * Math.pow(1 - f, 0.85) : w / 2 + Math.min((hs - y) * 1.7, w * 0.9 + 12);
    }
    const wob = 1 + 0.07 * (noise1(y / Math.max(p * 3, h * 0.12) + 1, sd) - 0.5) * 2;
    const b = bandAt(y);
    const notch = 1 - 0.05 * Math.max(0, noise1(y / Math.max(p * 1.5, h * 0.05) + 9, sd + 4) - 0.55) * 4;
    return (w / 2) * wob * notch * (1 + b.inset) * (b.ledge ? 1.025 : 1) * (1 - 0.04 * Math.pow((y - hs) / Math.max(1, h - hs), 3));
  };
  const top = (u) => h * (1 - 0.045 * noise1((x + u) / Math.max(p * 4, w * 0.12) + 5, sd + 1)) - 0.002 * h;
  const colorAt = (y, u, side) => {
    const b = bandAt(y);
    let c;
    if (y < hs) {
      const base = bands[0].c;
      c = flo ? mul3(mix3(base, [0.5, 0.38, 0.3], 0.5), 0.8 - 0.2 * (1 - y / hs)) : mix3(base, [0.72, 0.64, 0.52], 0.55);
      c = jitter(c, rng, 0.12);
    } else {
      c = b.c;
      const gully = 0.8 + 0.3 * noise1((x + u) / (w * 0.03 + p * 1.5) + 3, sd + 3);
      c = mul3(c, gully);
      const rel = (y - b.y0) / Math.max(1e-3, b.y1 - b.y0);
      if (rel < 0.22) c = mul3(c, 0.78);                 // shadow under the harder cap band
      if (y > h * 0.95) c = mul3(c, 1.06);
      c = jitter(c, rng, 0.05);
    }
    c = side ? shade(c, side, 0.05, 0.12, 0.5, 0.6) : shade(c, 0, y < hs ? 0.5 : 0.05, 1, 0.62, 0.42);
    if (tintAmt) c = mix3(c, tint, tintAmt);
    return c;
  };
  const ny = Math.max(3, Math.ceil(h / p));
  const rowH = h / ny;
  const zs = (y) => (y < hs && !flo ? -(hs - y) * 0.9 : 0);          // scree comes toward the camera
  // front face (for a floating mesa only the cliff: its underside is drawn whole below)
  for (let j = 0; j < ny; j++) {
    const y = (j + 0.5) * rowH;
    if (flo && y < hs) continue;
    const hw = halfW(y);
    const nu = Math.max(1, Math.round(2 * hw / p));
    for (let i = 0; i < nu; i++) {
      const u = -hw + (i + 0.5 + (rng() - 0.5) * 0.4) * 2 * hw / nu;
      const ht = top(u);
      if (y > ht) continue;
      const c = colorAt(y, u, 0);
      // (wide and low, so the strata stay lines; the last splat of a cliff row narrow, so the
      // cliff's end is an edge and not a fade; a row under the top lower still, to stop at it)
      const cliff = y >= hs, cw = 2 * hw / nu, end = cliff && (i === 0 || i === nu - 1);
      const sy = cliff ? Math.min(rowH * 0.55, Math.max(rowH * 0.22, (ht - y) / 1.7)) : rowH * 0.62;
      out(x + (end ? (i === 0 ? -1 : 1) * (hw - cw * 0.5) : u), y0 + y, -(d + zs(y) + (rng() - 0.5) * p * 0.4), end ? cw * 0.3 : cw * (cliff ? 0.78 : 0.62), sy, p * 0.25, c[0], c[1], c[2], 1, 0, 0, 0, 1, kind);
    }
    if (out.due()) yield;
  }
  // a crisp crest: one row of splats on the outline itself
  {
    const nu = Math.max(2, Math.round(w / p));
    for (let i = 0; i < nu; i++) {
      const u = -w / 2 + (i + 0.5) * w / nu;
      const ht = top(u);
      const c = colorAt(ht - rowH * 0.3, u, 0);
      out(x + u, y0 + ht - rowH * 0.42, -d, w / nu * 0.7, rowH * 0.24, p * 0.25, c[0], c[1], c[2], 1, 0, 0, 0, 1, kind);
    }
  }
  // the two ends, seen at an angle as the train passes
  const pd = p * 1.7;
  const nt = Math.max(1, Math.round(dep / pd));
  for (const side of [-1, 1]) {
    for (let j = 0; j < ny; j++) {
      const y = (j + 0.5) * rowH;
      if (flo && y < hs) continue;
      const hw = halfW(y);
      if (y > top(side * hw)) continue;
      for (let t = 0; t < nt; t++) {
        const c = colorAt(y, side * hw, side);
        out(x + side * hw * (1 - 0.0 * t), y0 + y, -(d + (t + 0.5) * dep / nt), p * 0.2, rowH * 0.62, dep / nt * 0.62, c[0], c[1], c[2], 1, 0, 0, 0, 1, kind);
      }
      if (out.due()) yield;
    }
  }
  if (flo) yield* underside(out, x, y0, d, w, dep, hs, h, p, halfW, colorAt, rng, sd, kind);
}

// The hanging underside of a floating mesa: rings of splats round a rounded rectangle (a
// superellipse) that fills the cliff block's footprint at the top (y = hs) and shrinks with halfW
// down to a point, each splat lying in the surface (along the ring and down the slope) and sized
// to overlap its neighbours both ways. The outline is roughened so it reads as scree, not a cone.
const RING_K = 48;
const RING_C = new Float64Array(RING_K + 1), RING_S = new Float64Array(RING_K + 1);
for (let k = 0; k <= RING_K; k++) {
  const t = (k / RING_K) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
  RING_C[k] = Math.sign(c) * Math.pow(Math.abs(c), 0.6); RING_S[k] = Math.sign(s) * Math.pow(Math.abs(s), 0.6);
}
function* underside(out, x, y0, d, w, dep, hs, h, p, halfW, colorAt, rng, sd, kind) {
  const cz = d + dep / 2;
  const nr = Math.max(4, Math.ceil(hs / (p * 0.9)));
  const dy = hs / nr;
  const cum = new Float64Array(RING_K + 1);
  for (let j = 0; j < nr; j++) {
    const y = hs - (j + 0.5) * dy;                       // from the top of the underside down
    const f = halfW(y) / (w / 2);
    if (f < 0.02) break;
    const a = (w / 2) * f, b = (dep / 2) * f;
    // how much the ring shrinks from one row to the next (df of the width fraction per row)
    const fn = halfW(Math.max(0, y - dy)) / (w / 2), fu = halfW(Math.min(hs, y + dy)) / (w / 2);
    const df = (fu - fn) * 0.5;
    cum[0] = 0;
    for (let k = 1; k <= RING_K; k++) cum[k] = cum[k - 1] + Math.hypot((RING_C[k] - RING_C[k - 1]) * a, (RING_S[k] - RING_S[k - 1]) * b);
    const per = cum[RING_K];
    const n = Math.max(6, Math.round(per / p));
    const step = per / n;
    let k = 1;
    const off = rng();
    for (let i = 0; i < n; i++) {
      const L = (i + off) * step;
      while (k < RING_K && cum[k] < L) k++;
      const t = (L - cum[k - 1]) / Math.max(1e-6, cum[k] - cum[k - 1]);
      const ux = RING_C[k - 1] + (RING_C[k] - RING_C[k - 1]) * t, us = RING_S[k - 1] + (RING_S[k] - RING_S[k - 1]) * t;
      // tangent along the ring and the outward normal, in (x, distance)
      const tx = (RING_C[k] - RING_C[k - 1]) * a, td = (RING_S[k] - RING_S[k - 1]) * b;
      const tl = Math.hypot(tx, td) || 1;
      const ex = tx / tl, ed = td / tl;
      let nx = ed, nd = -ex;
      if (nx * ux * a + nd * us * b < 0) { nx = -nx; nd = -nd; }
      // jagged: ribs and hollows that run down the slope (noise of the ring position, drifting a
      // little row by row), deeper toward the point
      const ang = L / per;
      const rib = noise1(ang * 22 + j * 0.12, sd + 7), rib2 = noise1(ang * 61 + j * 0.3, sd + 8);
      const rough = 1 + (0.16 * (rib - 0.5) * 2 + 0.07 * (rib2 - 0.5) * 2) * (0.5 + 0.8 * (1 - f));
      const px = x + ux * a * rough, pd = cz - us * b * rough;
      // the slope: one row down and in (splat space: z = -distance), and its length, which a
      // splat must reach along to overlap the next ring
      const sx = -ux * (w / 2) * df, sz = -us * (dep / 2) * df;
      const slant = Math.hypot(dy, sx, sz);
      let c = colorAt(y, ux * a, 0);
      const lightK = 0.88 + 0.12 * Math.max(0, -nd) - 0.1 * Math.max(0, nx);  // front lit, east end in shade
      c = mul3(c, lightK * (0.78 + 0.34 * rib));          // ribs catch light, hollows are dark
      const q = quatBasis(ex, 0, -ed, sx, -dy, sz);
      out(px, y0 + y + (rng() - 0.5) * dy * 0.3, -pd, step * 0.78, slant * 0.8, p * 0.25, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], kind);
    }
    if (out.due()) yield;
  }
  // the point: a few rough lumps where the rings close
  for (let k = 0; k < 3; k++) {
    const c = colorAt(dy * k, 0, 0);
    const r0 = Math.max(p * 0.5, halfW(dy * (k + 1)) * 0.6);
    out(x + (rng() - 0.5) * p * 0.4, y0 + dy * (k + 0.2), -(cz + (rng() - 0.5) * p * 0.4), r0, dy * 0.8, Math.max(r0 * dep / w, p * 0.5), c[0], c[1], c[2], 1, 0, 0, 0, 1, kind);
  }
}

// A low dune or alluvial fan: a flat dome of discs shaded by slope, with ripples.
function* dome(ctx, out, x, d, rx, ry, rz, rng, col, n) {
  const y0 = groundY(ctx, x, d);
  const s = Math.max(Math.sqrt(Math.PI * rx * rz / n) * 0.95, 0.4);
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * 0.98;
    const hh = ry * Math.pow(1 - r * r, 0.75);
    const dh = -1.5 * ry * r * Math.pow(1 - r * r + 1e-3, -0.25);
    const hx = dh * Math.cos(a) / rx, hd = dh * Math.sin(a) / rz;
    const nn = norm3(-hx, 1, hd);
    const q = quatUpTo(nn[0], nn[1], nn[2]);
    const rip = 0.94 + 0.1 * Math.sin((x + Math.cos(a) * r * rx) / 7 + Math.sin(d / 40));
    let c = mul3(shade(col, nn[0], nn[1], nn[2], 0.62, 0.5), rip);
    c = jitter(c, rng, 0.05);
    out.q(x + Math.cos(a) * r * rx, y0 + hh, -(d + Math.sin(a) * r * rz), s, s * 0.35, s * 0.9, c, 1, q, KIND.GROUND);
    if (out.due()) yield;
  }
}

// A far range: a vertical curtain of splats at distance d whose top edge is a world-x profile with
// ridged crests, strata bands by height and facets shaded by the profile slope. Gaps in the
// envelope leave long stretches of empty horizon.
//   o: { d, H (max height m), l1 (feature length), lenv (group length), gapLo, gapHi, salt, n, cols }
function* rangeWall(ctx, out, o) {
  const wsd = worldSeed(ctx);
  const prof = (wx) => {
    const n1 = noise1(wx / o.l1, wsd + o.salt), n2 = noise1(wx / (o.l1 * 0.23), wsd + o.salt + 1), n3 = noise1(wx / (o.l1 * 0.06), wsd + o.salt + 2);
    const rid = 1 - Math.abs(2 * (n1 * 0.55 + n2 * 0.3 + n3 * 0.15) - 1);
    const env = smooth(o.gapLo, o.gapHi, noise1(wx / o.lenv, wsd + o.salt + 7));
    return o.H * env * (0.12 + 0.88 * Math.pow(rid, 1.5));
  };
  const d = o.d;
  const rng = worldRng(ctx, 500, o.salt, ctx.index);        // chunk-local jitter only; the shape is world-hashed
  // columns across the chunk (plus a margin), pitch from the budget
  const colsN = Math.max(8, Math.round(Math.sqrt(o.n * ctx.length / (o.H * 0.6 + 1))));
  const dx = (ctx.length + 20) / colsN;
  const band = o.H * 0.06;
  for (let i = 0; i < colsN; i++) {
    // world-aligned columns: the same wx grid in every chunk
    const wx = (Math.floor((ctx.x0 - 10) / dx) + i) * dx + dx * 0.5;
    const H = prof(wx);
    if (H < 8) continue;
    const g = (prof(wx + dx) - prof(wx - dx)) / (2 * dx);
    const nrows = Math.max(2, Math.round(H / (o.H / (o.n / colsN))));
    const rowH = H / nrows;
    for (let j = 0; j < nrows; j++) {
      const y = (j + 0.5) * rowH;
      const bi = Math.floor((y + 40 * noise1(wx / 3000, wsd + o.salt + 9)) / band);
      const warm = smooth(0.35, 0, y / o.H);
      let c = mix3(o.cols[((bi % o.cols.length) + o.cols.length) % o.cols.length], [0.5, 0.36, 0.38], warm * 0.5);
      c = mul3(c, 0.88 + 0.24 * (hashInts(wsd, o.salt, bi) / 4294967296));
      c = shade(c, -clamp(g * 1.4, -1, 1), 0.15, 1, 0.55, 0.55);
      c = jitter(c, rng, 0.06);
      const x = wx - ctx.x0;
      out(x, y, -d, dx * 0.7, rowH * 0.62, d * 0.01, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.ROCK);
    }
    // crisp crest splat
    const c = shade(o.cols[0], -clamp(g * 1.4, -1, 1), 0.3, 1, 0.55, 0.55);
    out(wx - ctx.x0, H - 0.1 * rowH, -d, dx * 0.7, rowH * 0.5, d * 0.01, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.ROCK);
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// Roads and fences: lines in world space that cross every band
// ---------------------------------------------------------------------------------------------
const RCELL = 7200;
function roadIn(ctx, i) { return roadInWs(worldSeed(ctx), i); }
function roadInWs(wsd, i) {
  const h = (k) => hashInts(wsd, 600, i, k) / 4294967296;
  if (h(0) > 0.62) return null;
  const sx = i * RCELL + h(1) * 1200, len = 3200 + 3200 * h(2);
  const slope = (0.012 + 0.07 * h(3)) * (h(4) < 0.55 ? 1 : -1);
  const d0 = slope > 0 ? 50 + 110 * h(5) : 160 + 700 * h(5);
  return { i, sx, ex: sx + len, slope, d0, fence: h(6) < 0.6, fence2: h(7) < 0.25, id: h(8) };
}
const roadD = (r, wx) => r.d0 + r.slope * (wx - r.sx);

function* roads(ctx, out, dLo, dHi) {
  const a = Math.floor((ctx.x0 - 100) / RCELL), b = Math.floor((ctx.x0 + ctx.length + 100) / RCELL);
  for (let i = a - 1; i <= b; i++) {
    const r = roadIn(ctx, i);
    if (!r || r.ex < ctx.x0 - 100 || r.sx > ctx.x0 + ctx.length + 100) continue;
    const q = quatYaw(Math.atan2(r.slope, 1));
    for (let wx = Math.max(r.sx, ctx.x0 - 3) ; wx < Math.min(r.ex, ctx.x0 + ctx.length + 3); ) {
      const d = roadD(r, wx);
      const wid = 2.2 + 1.4 * smooth(0, 1, 0);       // half-width of the dirt road
      const step = clamp(0.0035 * d, 0.5, 40) / Math.min(1, Math.sqrt(out.density));
      if (d >= dLo && d < dHi && d > 36) {
        const x = wx - ctx.x0;
        const y = groundY(ctx, x, d);
        const k = 0.93 + 0.12 * noise1(wx / 7, 17);
        const c = mul3([0.66, 0.55, 0.42], k);
        const hw = Math.max(wid, 0.003 * d);
        out(x, y + lift(d) * 0.5, -d, step * 0.75, 0.008, hw, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], KIND.GROUND);
        // wheel ruts
        for (const off of [-0.45, 0.45]) {
          const cr = mul3(c, 0.78);
          out(x, y + lift(d) * 0.8, -(d + off * hw * 0.6), step * 0.75, 0.008, hw * 0.1, cr[0], cr[1], cr[2], 0.9, q[0], q[1], q[2], q[3], KIND.GROUND);
        }
      }
      wx += step;
      if (out.due()) yield;
    }
  }
}

// A post-and-wire fence beside each road, posts every 4.6 m of world x, converging with it.
function* roadFences(ctx, out, dLo, dHi) {
  const a = Math.floor((ctx.x0 - 100) / RCELL), b = Math.floor((ctx.x0 + ctx.length + 100) / RCELL);
  const P = 4.6;
  for (let i = a - 1; i <= b; i++) {
    const r = roadIn(ctx, i);
    if (!r || (!r.fence && !r.fence2)) continue;
    const sides = r.fence2 ? [5.0, -5.0] : [5.0];
    for (const off of sides) {
      const k0 = Math.ceil(Math.max(r.sx, ctx.x0 - 5) / P), k1 = Math.floor(Math.min(r.ex, ctx.x0 + ctx.length + 5) / P);
      for (let k = k0; k <= k1; k++) {
        const wx = k * P, d = roadD(r, wx) + off;
        if (d < Math.max(dLo, 34) || d >= dHi) continue;
        const x = wx - ctx.x0, y0 = groundY(ctx, x, d);
        // the post and three wire strands to the next one, all struts lying along the member
        const pr = Math.max(0.05, 0.0009 * d), hgt = 1.25;
        const lean = (hashInts(worldSeed(ctx), 81, k) & 255) / 255 - 0.5;
        strut(out, x, y0 - 0.05, -d, x + lean * 0.12, y0 + hgt, -d, pr, [0.34, 0.28, 0.22], 2, 1, KIND.FENCE);
        const d2 = roadD(r, wx + P) + off, y2 = groundY(ctx, x + P, d2), wr = Math.max(0.012, 0.0006 * d);
        for (const fy of [0.45, 0.8, 1.15]) strut(out, x, y0 + fy, -d, x + P, y2 + fy, -d2, wr, [0.4, 0.38, 0.34], 2, 0.9, KIND.FENCE);
        if (out.due()) yield;
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------
// People and animals: a handful of shaped splats each, legs as struts, drawn about 1.3 times life
// size so they read at 50 to 100 m. Every one is tagged MOVE.FLASH by the caller (withMove): it
// brightens on the beat but does not swell (a swelling body looks wrong).
// ---------------------------------------------------------------------------------------------
const LIFE = 1.3;
// A local frame on the ground: forward (fx, fd) in (x, distance) and across it, pz > 0 being the
// side away from the line (the far legs). F(px, py, pz) -> splat-space point.
function frame(x, y0, d, fx, fd) {
  let ax = -fd, ad = fx;
  if (ad < 0) { ax = -ax; ad = -ad; }               // across always points away from the line
  const F = (px, py, pz = 0) => [x + fx * px + ax * pz, y0 + py, -(d + fd * px + ad * pz)];
  F.dir = (px, py, pz = 0) => [fx * px + ax * pz, py, -(fd * px + ad * pz)];
  return F;
}
const SHIRTS = [[0.62, 0.16, 0.12], [0.16, 0.3, 0.55], [0.75, 0.72, 0.62], [0.2, 0.42, 0.3], [0.78, 0.55, 0.14], [0.12, 0.12, 0.13], [0.5, 0.2, 0.42]];
const TROUSERS = [[0.18, 0.2, 0.3], [0.42, 0.36, 0.26], [0.14, 0.13, 0.13], [0.3, 0.3, 0.28]];
const SKIN = [[0.62, 0.44, 0.32], [0.45, 0.3, 0.2], [0.7, 0.55, 0.44], [0.32, 0.22, 0.15]];

// A person. o: { pose: 'stand' | 'walk' | 'sit', shirt, legs, skin, hat (colour or null), pack
// (colour), stride 0..1, seat (height of the seat for 'sit') }. (fx, fd) is the way they face.
function person(out, x, y0, d, fx, fd, rng, o = {}) {
  const S = LIFE, F = frame(x, y0, d, fx, fd), kind = KIND.OTHER;
  const shirt = o.shirt || SHIRTS[Math.floor(rng() * SHIRTS.length)], legs = o.legs || TROUSERS[Math.floor(rng() * TROUSERS.length)];
  const skin = o.skin || SKIN[Math.floor(rng() * SKIN.length)];
  const rl = limb(0.075 * S, d), ra = limb(0.055 * S, d);
  const legsD = mul3(legs, 0.75);
  let hip = 0.92 * S;
  if (o.pose === 'sit') {
    hip = (o.seat || 0.45) * S + 0.08 * S;
    for (const side of [-1, 1]) {
      const k = F(0.42 * S, (o.seat || 0.45) * S + 0.05 * S, side * 0.1 * S);
      strut(out, ...F(0, hip, side * 0.1 * S), ...k, rl, side < 0 ? legs : legsD, 1, 1, kind);
      strut(out, ...k, ...F(0.46 * S, 0.02, side * 0.1 * S), rl * 0.9, side < 0 ? legs : legsD, 1, 1, kind);
    }
  } else {
    const st = o.pose === 'walk' ? 0.26 * S * (o.stride != null ? Math.cos(o.stride * 6.283) : 1) : 0.04 * S;
    for (const side of [-1, 1]) {
      const fxo = side * st;
      strut(out, ...F(0, hip, side * 0.09 * S), ...F(fxo, 0.03, side * 0.1 * S), rl, side < 0 ? legs : legsD, 2, 1, kind);
    }
  }
  // torso (a little wider than deep), shoulders, head
  const ty = hip + 0.3 * S;
  ell(out, ...F(o.pose === 'sit' ? -0.04 * S : 0, ty, 0), 0.32 * S, 0.19 * S, 0.12 * S, ...F.dir(0, 1, 0), shirt, kind);
  ell(out, ...F(0, ty + 0.25 * S, 0), 0.2 * S, 0.09 * S, 0.11 * S, ...F.dir(0, 0, 1), mul3(shirt, 1.06), kind);
  // arms: hanging, a little swing when walking
  const sw = o.pose === 'walk' ? 0.18 * S : 0.04 * S;
  for (const side of [-1, 1]) {
    const handX = o.pose === 'sit' ? 0.25 * S : -side * sw;
    strut(out, ...F(0, ty + 0.26 * S, side * 0.22 * S), ...F(handX, ty - 0.28 * S, side * 0.24 * S), ra, side < 0 ? shirt : mul3(shirt, 0.78), 2, 1, kind);
  }
  ell(out, ...F(0.02 * S, ty + 0.48 * S, 0), 0.12 * S, 0.14 * S, 0.12 * S, 0, 1, 0, skin, kind);
  if (o.hat) {
    ell(out, ...F(0.02 * S, ty + 0.6 * S, 0), 0.2 * S, 0.035 * S, 0.2 * S, 1, 0, 0, o.hat, kind);
    ell(out, ...F(0.02 * S, ty + 0.65 * S, 0), 0.11 * S, 0.07 * S, 0.11 * S, 0, 1, 0, o.hat, kind);
  }
  if (o.pack) ell(out, ...F(-0.2 * S, ty + 0.05 * S, 0), 0.24 * S, 0.17 * S, 0.14 * S, ...F.dir(0, 1, 0), o.pack, kind);
}

// Four-legged animals. A spec in metres (before LIFE): body half-length a, body centre height by,
// body radii rb (up) and rw (across), the neck from n0 to n1 (forward, up), head length hl, legs
// thickness lr, colours, and extras.
const BEASTS = {
  horse: { a: 0.78, by: 1.28, rb: 0.34, rw: 0.3, n0: [0.6, 1.45], n1: [1.0, 1.95], hl: 0.34, lr: 0.06, tail: [-0.86, 1.42, -0.98, 0.7], mane: true },
  pronghorn: { a: 0.56, by: 0.95, rb: 0.24, rw: 0.2, n0: [0.46, 1.05], n1: [0.62, 1.42], hl: 0.22, lr: 0.04, tail: null, horns: true, rump: true },
};
// a llama stands tall on a long upright neck with long ears; a vicuna is smaller, fawn above and
// white below (rump: the pale belly and rump patch)
BEASTS.llama = { a: 0.62, by: 1.12, rb: 0.3, rw: 0.26, n0: [0.5, 1.25], n1: [0.64, 2.05], hl: 0.24, lr: 0.05, tail: [-0.66, 1.25, -0.74, 1.0], ears: true };
BEASTS.vicuna = { a: 0.5, by: 0.92, rb: 0.22, rw: 0.19, n0: [0.4, 1.02], n1: [0.55, 1.62], hl: 0.2, lr: 0.035, tail: null, ears: true, rump: true };
const LLAMAS = [[0.78, 0.76, 0.72], [0.55, 0.36, 0.22], [0.22, 0.17, 0.14], [0.7, 0.58, 0.42], [0.42, 0.3, 0.22]];
const HORSES = [[0.4, 0.23, 0.13], [0.54, 0.3, 0.16], [0.12, 0.1, 0.09], [0.6, 0.58, 0.55], [0.66, 0.5, 0.32]];

function beast(out, x, y0, d, fx, fd, spec, col, rng, o = {}) {
  const S = LIFE, B = spec, F = frame(x, y0, d, fx, fd), kind = KIND.OTHER;
  const cs = mul3(col, 0.68), cl = mul3(col, 1.12), dark = o.dark || mul3(col, 0.45);
  const rl = limb(B.lr * S, d);
  // legs: near pair in the body's colour, far pair in shade; a stride swings them
  const st = o.stride != null ? o.stride : rng();
  const ly = (B.by - B.rb * 0.6) * S;
  for (const [lx, side] of [[0.66, 1], [-0.76, 1], [0.72, -1], [-0.7, -1]]) {
    const sw = (side > 0 ? st - 0.5 : 0.5 - st) * (lx > 0 ? 0.35 : -0.35) * B.a * S;
    const top = F(lx * B.a * S, ly, side * B.rw * 0.55 * S), knee = F(lx * B.a * S + sw * 0.4, ly * 0.45, side * B.rw * 0.55 * S);
    const foot = F(lx * B.a * S + sw, 0.02, side * B.rw * 0.55 * S);
    const lc = side > 0 ? mul3(cs, 0.8) : cs;
    strut(out, ...top, ...knee, rl * 1.3, lc, 1, 1, kind);
    strut(out, ...knee, ...foot, rl, o.socks ? mul3(lc, 0.5) : lc, 1, 1, kind);
  }
  // body
  ell(out, ...F(0, B.by * S, 0), B.a * S, B.rb * S, B.rw * S, ...F.dir(1, 0.03, 0), col, kind);
  ell(out, ...F(0.05 * S, (B.by - B.rb * 0.45) * S, 0.02), B.a * 0.78 * S, B.rb * 0.55 * S, B.rw * 0.92 * S, ...F.dir(1, 0, 0), B.rump ? [0.8, 0.78, 0.72] : cs, kind);   // belly
  ell(out, ...F(B.a * 0.55 * S, (B.by + B.rb * 0.15) * S, 0), B.a * 0.4 * S, B.rb * 0.95 * S, B.rw * 0.95 * S, ...F.dir(1, 0.2, 0), cl, kind);      // shoulders
  if (B.rump) ell(out, ...F(-B.a * 0.92 * S, B.by * S, 0), B.a * 0.16 * S, B.rb * 0.8 * S, B.rw * 0.9 * S, ...F.dir(0, 1, 0), [0.8, 0.79, 0.74], kind);
  // neck and head: up, or down to graze
  const graze = !!o.graze;
  const n1 = graze ? [B.n0[0] + (B.n1[1] - B.n0[1]) * 0.6, 0.35] : B.n1;
  strut(out, ...F(B.n0[0] * S, B.n0[1] * S), ...F(n1[0] * S, n1[1] * S), limb(B.rb * 0.5 * S, d), col, 2, 1, kind);
  if (B.mane) strut(out, ...F((B.n0[0] - 0.05) * S, (B.n0[1] + 0.2) * S), ...F((n1[0] - 0.06) * S, (n1[1] + 0.12) * S), limb(0.06 * S, d), dark, 2, 1, kind);
  const hd = graze ? [0.25, -0.9] : [0.75, -0.55];
  ell(out, ...F((n1[0] + hd[0] * B.hl * 0.6) * S, (n1[1] + hd[1] * B.hl * 0.6) * S), B.hl * S, B.hl * 0.36 * S, B.hl * 0.3 * S, ...F.dir(hd[0], hd[1], 0), cl, kind);
  if (B.horns) for (const side of [-1, 1]) strut(out, ...F((n1[0] - 0.02) * S, (n1[1] + 0.05) * S, side * 0.05 * S), ...F((n1[0] - 0.04) * S, (n1[1] + 0.32) * S, side * 0.06 * S), limb(0.025 * S, d), [0.1, 0.09, 0.08], 1, 1, kind);
  if (B.ears) for (const side of [-1, 1]) strut(out, ...F(n1[0] * S, (n1[1] + 0.04) * S, side * 0.05 * S), ...F((n1[0] - 0.03) * S, (n1[1] + 0.17) * S, side * 0.06 * S), limb(0.025 * S, d), cl, 1, 1, kind);
  if (B.tail) {
    const t = B.tail;
    if (B.brush) ell(out, ...F((t[0] + t[2]) * 0.5 * S, (t[1] + t[3]) * 0.5 * S), Math.hypot(t[2] - t[0], t[3] - t[1]) * 0.55 * S, 0.08 * S, 0.08 * S, ...F.dir(t[2] - t[0], t[3] - t[1], 0), cs, kind);
    else strut(out, ...F(t[0] * S, t[1] * S), ...F(t[2] * S, t[3] * S), limb(0.07 * S, d), dark, 2, 1, kind);
  }
}

// A flamingo: a pink body on one or two long legs, the neck in an S, the head down to feed or up.
function flamingo(out, x, y0, d, fx, fd, rng, o = {}) {
  const S = LIFE, F = frame(x, y0, d, fx, fd), kind = KIND.OTHER;
  const pink = jitter(o.col || [0.8, 0.46, 0.52], rng, 0.08), deep = mul3(pink, 0.78), leg = [0.7, 0.42, 0.44];
  const rl = limb(0.022 * S, d);
  const hip = 0.95 * S;
  strut(out, ...F(0, hip, 0.03), ...F(0.02 * S, 0.02, 0.03), rl, leg, 2, 1, kind);
  if (o.oneLeg) strut(out, ...F(0, hip, -0.03), ...F(0.12 * S, hip * 0.62, -0.03), rl, leg, 1, 1, kind);
  else strut(out, ...F(0, hip, -0.04), ...F(-0.12 * S, 0.02, -0.04), rl, mul3(leg, 0.85), 2, 1, kind);
  ell(out, ...F(0, hip + 0.15 * S, 0), 0.3 * S, 0.14 * S, 0.13 * S, ...F.dir(1, 0.15, 0), pink, kind);
  ell(out, ...F(-0.26 * S, hip + 0.17 * S, 0), 0.12 * S, 0.06 * S, 0.09 * S, ...F.dir(1, -0.3, 0), [0.15, 0.1, 0.1], kind);   // black flight feathers at the tail
  const rn = limb(0.035 * S, d);
  if (o.feed) {
    const a = F(0.24 * S, hip + 0.2 * S), b = F(0.5 * S, hip + 0.45 * S), c = F(0.56 * S, 0.2 * S);
    strut(out, ...a, ...b, rn, pink, 1, 1, kind);
    strut(out, ...b, ...c, rn, pink, 2, 1, kind);
    ell(out, ...F(0.56 * S, 0.12 * S), 0.07 * S, 0.05 * S, 0.04 * S, 0, 1, 0, [0.16, 0.12, 0.12], kind);
  } else {
    const a = F(0.24 * S, hip + 0.2 * S), b = F(0.14 * S, hip + 0.55 * S), c = F(0.2 * S, hip + 0.85 * S);
    strut(out, ...a, ...b, rn, pink, 1, 1, kind);
    strut(out, ...b, ...c, rn, pink, 1, 1, kind);
    ell(out, ...F(0.25 * S, hip + 0.87 * S), 0.07 * S, 0.05 * S, 0.05 * S, ...F.dir(1, 0, 0), deep, kind);
    strut(out, ...F(0.3 * S, hip + 0.87 * S), ...F(0.38 * S, hip + 0.8 * S), limb(0.022 * S, d), [0.14, 0.11, 0.1], 1, 1, kind);
  }
}

// A vulture (a turkey vulture: dark, a small bare red head, silvery flight feathers beneath).
// Perched: an upright teardrop, shoulders hunched, the folded wings down its back past a short
// tail, the small red head a little forward. Flying (it hangs still, circling at heading ang): a
// slim body with the head and a fan of tail along the heading, each wing a broad flat arm (dark
// lining in front, a silvery band behind) and a hand ending in splayed dark fingers, in a shallow V,
// the span 2.8 S. Its wings' plane is turned about 25 degrees further towards the window than level:
// from below and well out, a level bird with its heading along the line is edge on.
function vulture(out, x, y, d, rng, flying, ang = 0) {
  const S = LIFE, kind = KIND.OTHER, z = -d;
  const body = jitter([0.13, 0.11, 0.1], rng, 0.1), head = [0.56, 0.24, 0.2];
  if (!flying) {
    const fw = Math.sin(x * 12.9898 + d * 78.233) < 0 ? 1 : -1;                                  // which way it faces (no draw: the rng's sequence stays as it was)
    ell(out, x, y + 0.26 * S, z, 0.17 * S, 0.14 * S, 0.13 * S, 0.12 * fw, 1, 0, body, kind);        // the lower body, broad
    ell(out, x + 0.02 * fw * S, y + 0.45 * S, z, 0.12 * S, 0.11 * S, 0.11 * S, 0.3 * fw, 1, 0, mul3(body, 1.15), kind);   // hunched shoulders
    ell(out, x - 0.05 * fw * S, y + 0.26 * S, z + 0.06 * S, 0.24 * S, 0.06 * S, 0.1 * S, -0.25 * fw, 1, 0, mul3(body, 0.8), kind);   // the folded wing down its back
    ell(out, x - 0.08 * fw * S, y + 0.03 * S, z, 0.1 * S, 0.035 * S, 0.06 * S, -0.3 * fw, 1, 0, mul3(body, 0.7), kind);     // tail
    ell(out, x + 0.09 * fw * S, y + 0.55 * S, z, 0.055 * S, 0.045 * S, 0.045 * S, fw, -0.3, 0, head, kind);                   // the bare red head
    ell(out, x + 0.15 * fw * S, y + 0.53 * S, z, 0.03 * S, 0.015 * S, 0.015 * S, fw, -0.5, 0, [0.72, 0.68, 0.6], kind);        // pale bill
    return;
  }
  const Sp = 2.8 * S, k = 0.6, dh = 0.12, tau = 0.45, ct = Math.cos(tau), st = Math.sin(tau);
  const R = (v) => [v[0], v[1] * ct + v[2] * st, v[2] * ct - v[1] * st];
  const f = R([Math.cos(ang), 0, -Math.sin(ang)]), w = R([-Math.sin(ang), 0, -Math.cos(ang)]), u = R([0, 1, 0]);
  // the point a along the heading, e out along wing side sg, up in the V (shares of the span)
  const P = (a, e, sg = 1) => [x + (f[0] * a + w[0] * sg * e + u[0] * e * Math.tan(dh)) * Sp, y + (f[1] * a + w[1] * sg * e + u[1] * e * Math.tan(dh)) * Sp, z + (f[2] * a + w[2] * sg * e + u[2] * e * Math.tan(dh)) * Sp];
  // a flat panel at point c: half-length la along unit vector A, half-width lb along B, thin across
  const panel = (c, A, la, B, lb, col) => { const q = quatBasis(A[0], A[1], A[2], B[0], B[1], B[2]); out(c[0], c[1], c[2], la * k * Sp, lb * k * Sp, 0.012 * Sp, col[0], col[1], col[2], 1, q[0], q[1], q[2], q[3], kind); };
  const along = (A, B) => { const v = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  ell(out, ...P(-0.02, 0), 0.09 * k * Sp, 0.035 * k * Sp, 0.035 * k * Sp, ...f, body, kind);
  ell(out, ...P(0.14, 0), 0.035 * k * Sp, 0.025 * k * Sp, 0.025 * k * Sp, ...f, head, kind);
  panel(P(-0.2, 0), f, 0.07, u, 0.045, mul3(body, 0.9));                                         // the tail, a fan
  for (const sg of [-1, 1]) {
    const sp = along(P(0, 0.05, sg), P(0, 0.3, sg)), sp2 = along(P(0, 0.26, sg), P(-0.03, 0.42, sg));
    panel(P(0.015, 0.16, sg), sp, 0.13, f, 0.06, body);                             // the arm, its dark lining
    panel(P(-0.07, 0.16, sg), sp, 0.13, f, 0.035, [0.34, 0.33, 0.32]);                         // the silvery flight feathers
    panel(P(-0.025, 0.33, sg), sp2, 0.085, f, 0.065, [0.22, 0.21, 0.2]);                       // the hand
    for (let j = 0; j < 4; j++) {                                                                // the fingers, splayed
      const g = (j - 1.5) / 4;
      strut(out, ...P(-0.03 + 0.06 * g, 0.39, sg), ...P(-0.04 + 0.18 * g, 0.5 - 0.04 * Math.abs(g), sg), limb(0.008 * Sp, d), [0.08, 0.07, 0.07], 1, 1, kind);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Vehicles
// ---------------------------------------------------------------------------------------------
const PAINT = [[0.55, 0.16, 0.12], [0.2, 0.32, 0.5], [0.72, 0.7, 0.64], [0.3, 0.4, 0.3], [0.66, 0.52, 0.2], [0.16, 0.16, 0.17], [0.5, 0.3, 0.2]];
const RUSTS = [[0.46, 0.26, 0.16], [0.38, 0.22, 0.15], [0.5, 0.3, 0.2], [0.32, 0.21, 0.16]];
const GLASS = [0.16, 0.18, 0.2];

// A car or pickup, side on: a lower body, a glasshouse with dark windows, four wheels.
//   o: { pickup, wreck (rust, no glass, sunk on its rims), col }
function* car(out, x, y0, d, dir, r, s, o = {}) {
  out = withMove(out, MOVE.STILL);   // rigid: nothing on the beat
  const kind = KIND.OTHER, col = o.col || PAINT[Math.floor(r() * PAINT.length)];
  const L = o.pickup ? 5.2 : 4.6, W = 1.85, sink = o.wreck ? 0.25 : 0;
  const yb = y0 + 0.32 - sink;
  yield* box(out, x, yb, d, 1, 0, L, W, 0.72, col, s, kind, r);
  const cabL = o.pickup ? 2.0 : 2.5, cabX = x - dir * (o.pickup ? 0.5 : 0.25);
  const win = o.wreck ? mul3(col, 0.35) : GLASS;
  yield* box(out, cabX, yb + 0.72, d, 1, 0, cabL, W * 0.9, 0.62, col, s * 0.8, kind, r, {
    colorAt: (f, u, v, c) => (f < 4 && v > 0.08 && v < 0.52 && (f > 1 || (u > 0.12 && u < cabL - 0.12 && Math.abs(u - cabL / 2) > 0.08)) ? win : c),
  });
  if (o.pickup) yield* box(out, x + dir * 1.55, yb + 0.72, d, 1, 0, 1.9, W, 0.3, mul3(col, 0.9), s * 0.8, kind, r, { top: mul3(col, 0.4) });
  for (const wx of [-1.45, 1.45]) for (const side of [-1, 1]) {
    const tyre = o.wreck && side < 0 && wx > 0 ? null : [0.1, 0.09, 0.09];
    if (tyre) wheel(out, x + wx * (L / 4.6), y0 + 0.36 - sink * 0.6, -(d + side * (W / 2 + 0.02)), 0.36, 0, side < 0 ? 1 : -1, kind, tyre, o.wreck ? [0.36, 0.22, 0.15] : [0.5, 0.49, 0.46]);
  }
}

// A small lorry: a cab and a box body. dir: the way it faces along x.
function* truck(out, x, y0, d, dir, r, s, col = [0.72, 0.71, 0.68], cab = PAINT[Math.floor(r() * 3)]) {
  out = withMove(out, MOVE.STILL);
  const kind = KIND.OTHER;
  yield* box(out, x - dir * 1.0, y0 + 1.0, d, 1, 0, 5.2, 2.3, 2.5, col, s, kind, r);
  yield* box(out, x + dir * 2.4, y0 + 0.75, d, 1, 0, 1.7, 2.2, 2.0, cab, s, kind, r, {
    colorAt: (f, u, v, c) => (v > 1.0 && v < 1.7 && (f === 3 || f === 2 || (u > 0.3 && u < 1.5)) ? GLASS : c),
  });
  for (const wx of [-2.6, -1.5, 2.3]) for (const side of [-1, 1]) wheel(out, x + dir * wx, y0 + 0.5, -(d + side * 1.1), 0.5, 0, side < 0 ? 1 : -1, kind);
}

// ---------------------------------------------------------------------------------------------
// Places on the flat. Each is drawn from its own rng (makeRng(p.seed)), the same in every chunk.
// x = p.x - ctx.x0 (chunk-local), d = p.d.
// ---------------------------------------------------------------------------------------------
const sOf = (out, d, k = 0.9) => Math.max(0.12, detail(out, d, k));
const lit = (ctx) => ctx.hour != null && (ctx.hour >= 18.4 || ctx.hour < 6);
const SALT_W = [0.8, 0.79, 0.76];

// Salt works: rows of conical salt piles, a conveyor stacker feeding them and a front loader.
function* saltworks(ctx, out, p, r, bo = out) {
  const x = p.x - ctx.x0, d = p.d, s = sOf(out, d, 0.8);
  const rows = r() < 0.6 ? 2 : 1, n = 4 + Math.floor(r() * 4);
  const R0 = 4.5 + 2 * r(), H0 = 3 + 1.6 * r(), gap = R0 * 2.25;
  for (let row = 0; row < rows; row++) {
    const dd = d + row * (R0 * 2.3 + 3);
    for (let k = 0; k < n; k++) {
      const skip = row === 1 && r() < 0.3, px = x + (k - (n - 1) / 2) * gap + (row ? gap * 0.5 : 0) + (r() - 0.5) * 2;
      const kR = 0.8 + 0.35 * r();
      if (skip) continue;
      const R = R0 * kR, H = H0 * kR;
      shadowDisc(ctx, out, px + R * 0.35, dd + R * 0.25, R * 1.15, R * 0.8, r, 0.66);
      // the piles are a chorus, each its own group along the row (k + 3 * row), so a few lift at a time
      yield* cone(withMove(out, chorus(k + 3 * row)), px, groundY(ctx, px, dd) - 0.1, -dd, R, H, SALT_W, s, KIND.BUILDING, r, { foot: 0.16, footCol: [0.58, 0.54, 0.47] });
    }
  }
  // the stacker: a truss from a hopper on the ground up over the first pile, on an A-frame
  const steel = [0.52, 0.4, 0.26], rr = limb(0.06, d);
  const end = x - ((n - 1) / 2) * gap, yg = groundY(ctx, end, d);
  const T = [end + 0.6, yg + H0 + 1.5, -d], B = [end - gap * 1.5, yg + 1.1, -(d - 0.5)];
  const at = (t, dy, dz) => [lerp(B[0], T[0], t), lerp(B[1], T[1], t) + dy, lerp(B[2], T[2], t) + dz];
  for (const dz of [-0.45, 0.45]) for (const dy of [0, -0.7]) strut(bo, ...at(0, dy, dz), ...at(1, dy, dz), rr, steel, 6, 1, KIND.BUILDING);
  for (let k = 0; k <= 8; k++) {
    const t = k / 8;
    for (const dz of [-0.45, 0.45]) strut(bo, ...at(t, 0, dz), ...at(t, -0.7, dz), rr * 0.7, steel, 1, 1, KIND.BUILDING);
    strut(bo, ...at(t, 0, -0.45), ...at(t, 0, 0.45), rr * 0.7, steel, 1, 1, KIND.BUILDING);
    if (k < 8) strut(bo, ...at(t, 0, 0.45), ...at(t + 1 / 8, -0.7, 0.45), rr * 0.6, steel, 1, 1, KIND.BUILDING);
  }
  strut(bo, ...at(0, 0.12, 0), ...at(1, 0.12, 0), limb(0.12, d), [0.24, 0.22, 0.2], 4, 1, KIND.BUILDING);   // the belt
  const leg = at(0.62, -0.7, 0);
  for (const dz of [-1.4, 1.4]) strut(bo, leg[0], yg, leg[2] + dz, ...leg, rr * 1.2, steel, 3, 1, KIND.BUILDING);
  yield* box(bo, B[0] - 0.5, yg, d - 0.5, 1, 0, 2.2, 2.2, 1.3, [0.46, 0.36, 0.24], s * 0.7, KIND.BUILDING, r);   // hopper
  if (out.due()) yield;
  // a front loader working the piles, its bucket heaped with salt
  const lx = x + ((n - 1) / 2) * gap * (r() < 0.5 ? 1 : 0.2) + 4, ld = d - R0 - 4, dir = r() < 0.5 ? 1 : -1;
  yield* loader(ctx, out, lx, ld, dir, r, s);
}
function* loader(ctx, out0, x, d, dir, r, s) {
  const out = withMove(out0, MOVE.STILL);   // a machine: rigid, nothing on the beat
  const y0 = groundY(ctx, x, d), yel = [0.78, 0.6, 0.12], kind = KIND.BUILDING;
  shadowDisc(ctx, out0, x + 0.6, d + 0.6, 3.2, 1.8, r);
  yield* box(out, x - dir * 0.5, y0 + 0.75, d, 1, 0, 4.0, 2.1, 1.25, yel, s * 0.7, kind, r);
  yield* box(out, x - dir * 0.7, y0 + 2.0, d, 1, 0, 1.6, 1.6, 1.5, yel, s * 0.6, kind, r, {
    colorAt: (f, u, v, c) => (f < 4 && v > 0.45 && v < 1.35 && Math.min(u, (f > 1 ? 1.6 : 1.6) - u) > 0.12 ? GLASS : c),
  });
  for (const wx of [-1.5, 1.2]) for (const side of [-1, 1]) wheel(out, x + dir * wx, y0 + 0.78, -(d + side * 1.15), 0.78, 0, side < 0 ? 1 : -1, kind);
  const rr = limb(0.1, d);
  for (const dz of [-0.85, 0.85]) strut(out, x + dir * 0.4, y0 + 2.2, -(d + dz), x + dir * 2.9, y0 + 0.95, -(d + dz), rr, mul3(yel, 0.85), 2, 1, kind);
  yield* box(out, x + dir * 3.3, y0 + 0.15, d, 1, 0, 1.0, 2.6, 0.95, mul3(yel, 0.7), s * 0.6, kind, r);
  ell(out, x + dir * 3.3, y0 + 1.15, -d, 0.55, 0.3, 1.2, 1, 0, 0, SALT_W, kind);
}

// Evaporation ponds: shallow rectangles of brine in pink, rust, turquoise and white, held by low
// earth dykes, and a pump hut. The dykes are what reads from the train; the colour fills between.
const POND_COLS = [[0.8, 0.5, 0.58], [0.74, 0.36, 0.48], [0.66, 0.32, 0.2], [0.24, 0.62, 0.6], [0.36, 0.66, 0.5], [0.8, 0.8, 0.78], [0.76, 0.48, 0.24]];
function* ponds(ctx, out, p, r) {
  const x = p.x - ctx.x0, d0 = p.d;
  const nx = 2 + Math.floor(r() * 3), nd = r() < 0.6 ? 2 : 1;
  const Lx = 42 + 22 * r(), Ld = 14 + 8 * r(), dk = 3;
  const xs = x - (nx * (Lx + dk)) / 2;
  const dens = Math.min(1, Math.sqrt(out.density));
  const earth = [0.6, 0.53, 0.44], earthTop = [0.7, 0.64, 0.54];
  const cols = [];
  for (let k = 0; k < nx * nd; k++) cols.push(POND_COLS[Math.floor(r() * POND_COLS.length)]);
  for (let j = 0; j < nd; j++) {
    for (let i = 0; i < nx; i++) {
      const px0 = xs + i * (Lx + dk) + dk / 2, pd0 = d0 + j * (Ld + dk);
      const col = cols[j * nx + i], dm = pd0 + Ld / 2;
      const sp = Math.max(1.0, 0.016 * dm) / dens;
      const nu = Math.ceil(Lx / (sp * 1.3)), nv = Math.ceil(Ld / (sp * 0.9));
      for (let u = 0; u < nu; u++) {
        const px = px0 + ((u + 0.5) / nu) * Lx;
        if (px < -Lx / nu || px > ctx.length + Lx / nu) { r(); continue; }
        for (let v = 0; v < nv; v++) {
          const pd = pd0 + ((v + 0.5) / nv) * Ld;
          let c = mix3(col, [0.72, 0.78, 0.84], 0.04 + 0.08 * (v / nv));
          c = jitter(c, r, 0.03);
          out(px, groundY(ctx, px, pd) + 0.2, -pd, (Lx / nu) * 0.8, 0.015, (Ld / nv) * 0.85, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.GROUND);
        }
        if (out.due()) yield;
      }
    }
  }
  // dykes: along the line in front of, between and behind the rows, and across between ponds
  const rd = Math.max(0.5, 0.004 * d0), y = (px, pd) => groundY(ctx, px, pd);
  const X0 = xs, X1 = xs + nx * (Lx + dk);
  for (let j = 0; j <= nd; j++) {
    const pd = d0 + j * (Ld + dk) - dk / 2;
    for (let k = 0; k < 4; k++) {
      const a = X0 + (k / 4) * (X1 - X0), b = X0 + ((k + 1) / 4) * (X1 - X0);
      strut(out, a, y(a, pd) + 0.4, -pd, b, y(b, pd) + 0.4, -pd, rd, earth, 4, 1, KIND.GROUND);
      strut(out, a, y(a, pd) + 0.85, -(pd - rd * 0.3), b, y(b, pd) + 0.85, -(pd - rd * 0.3), rd * 0.55, earthTop, 4, 1, KIND.GROUND);
    }
  }
  for (let i = 0; i <= nx; i++) {
    const px = xs + i * (Lx + dk);
    const a = d0 - dk / 2, b = d0 + nd * (Ld + dk) - dk / 2;
    strut(out, px, y(px, a) + 0.3, -a, px, y(px, b) + 0.3, -b, rd, mul3(earth, 0.9), 3, 1, KIND.GROUND);
    strut(out, px, y(px, a) + 0.62, -a, px, y(px, b) + 0.62, -b, rd * 0.55, earthTop, 3, 1, KIND.GROUND);
  }
  if (out.due()) yield;
  // the pump hut at one end, a pipe into the first pond
  const hx = X0 - 7, s = sOf(out, d0, 0.8);
  yield* box(out, hx, y(hx, d0 + 4) - 0.1, d0 + 4, 1, 0, 3.4, 3.0, 2.6, [0.62, 0.6, 0.56], s, KIND.BUILDING, r, { top: [0.4, 0.36, 0.33], colorAt: (f, u, v, c) => (f === 0 && u > 1.3 && u < 2.1 && v < 2.0 ? [0.2, 0.18, 0.16] : c) });
  strut(out, hx + 1.7, y(hx, d0) + 0.5, -(d0 + 4), X0 + 2, y(X0, d0) + 0.5, -(d0 + 4), limb(0.12, d0), [0.3, 0.3, 0.32], 3, 1, KIND.BUILDING);
}

// A graveyard of steam: a dead siding of rusted rails with a locomotive or two, tenders and wagons
// standing where they were left, one wagon tipped over beside the track.
function* locos(ctx, out, p, r) {
  const x = p.x - ctx.x0, d = p.d, y0 = groundY(ctx, x, d), s = sOf(out, d, 1.1);
  const len = 120 + 50 * r(), xa = x - len / 2, rr = limb(0.07, d);
  const rail = [0.3, 0.2, 0.15];
  for (const off of [-0.72, 0.72]) strut(out, xa, y0 + 0.2, -(d + off), xa + len, y0 + 0.2, -(d + off), rr, rail, 10, 1, KIND.OTHER);
  for (let u = 0.8; u < len; u += 1.6) {
    if (r() < 0.12) continue;
    const c = jitter([0.38, 0.33, 0.28], r, 0.1);
    strut(out, xa + u, y0 + 0.09, -(d - 1.25), xa + u, y0 + 0.09, -(d + 1.25), limb(0.12, d), c, 1, 1, KIND.OTHER);
  }
  for (let u = 1; u < len; u += 2.4) {
    const c = jitter([0.44, 0.4, 0.36], r, 0.08), px = xa + u;
    out(px, y0 + Math.min(0.25, lift(d) * 0.4), -d, 1.6, 0.04, 2.0, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.GROUND);
  }
  if (out.due()) yield;
  const yr = y0 + 0.26, dir = r() < 0.5 ? 1 : -1;
  let cx = dir > 0 ? xa + len - 8 : xa + 8;
  const step = (L) => { const c = cx - dir * L / 2; cx -= dir * (L + 1.2); return c; };
  // the dead train answers in turns: each engine, tender and wagon one of a pair of groves, the next
  // one the other, so the rusting line ripples on the beat
  let vk = (p.seed >>> 7) & 1;
  const vo = () => withMove(out, gPair(1, vk++));
  const nLoco = r() < 0.35 ? 2 : 1;
  for (let k = 0; k < nLoco; k++) {
    const col = RUSTS[Math.floor(r() * RUSTS.length)];
    yield* steamLoco(vo(), step(10.5), yr, d, dir, col, r, s);
    yield* tender(vo(), step(6), yr, d, col, r, s);
    if (k === 0) cx -= dir * (6 + 10 * r());
  }
  const nw = 2 + Math.floor(r() * 4);
  for (let k = 0; k < nw && Math.abs(cx - x) < len / 2 - 6; k++) {
    const t = r(), col = RUSTS[Math.floor(r() * RUSTS.length)];
    if (t < 0.4) yield* boxWagon(vo(), step(8.5), yr, d, col, r, s);
    else if (t < 0.7) yield* oreWagon(vo(), step(7), yr, d, col, r, s);
    else yield* tankWagon(vo(), step(8), yr, d, col, r, s);
    if (r() < 0.3) cx -= dir * (4 + 8 * r());
  }
  // a wagon tipped onto its side beyond the track
  if (r() < 0.6) {
    const tx = x + (r() - 0.5) * len * 0.6;
    yield* box(vo(), tx, y0 - 0.1, d + 4.2, 1, 0, 8.5, 2.4, 2.7, RUSTS[Math.floor(r() * RUSTS.length)], s, KIND.OTHER, r, { colorAt: (f, u, v, c) => (f === 4 ? mul3(c, 0.8) : c) });
  }
}
function bogie(out, x, yr, d, k, s) {
  const dark = [0.16, 0.14, 0.13];
  out(x, yr + 0.55, -(d - 1.05), 1.0, 0.24, 0.08, dark[0], dark[1], dark[2], 1, 0, 0, 0, 1, KIND.OTHER);
  for (const wx of [-0.75, 0.75]) for (const side of [-1, 1]) wheel(out, x + wx, yr + 0.45, -(d + side * 0.95), 0.45, 0, side < 0 ? 1 : -1, KIND.OTHER, [0.14, 0.12, 0.11], [0.34, 0.22, 0.15]);
}
function* steamLoco(out, x, yr, d, dir, col, r, s) {
  const kind = KIND.OTHER, dark = [0.13, 0.12, 0.11], z = -d;
  yield* box(out, x, yr + 0.85, d, 1, 0, 10, 2.3, 0.45, dark, s, kind, r);
  for (const wx of [-1.9, -0.3, 1.3]) for (const side of [-1, 1]) wheel(out, x + dir * wx, yr + 0.8, -(d + side * 1.02), 0.8, 0, side < 0 ? 1 : -1, kind, [0.15, 0.12, 0.11], mul3(col, 1.1));
  for (const wx of [3.4]) for (const side of [-1, 1]) wheel(out, x + dir * wx, yr + 0.45, -(d + side * 0.95), 0.45, 0, side < 0 ? 1 : -1, kind);
  strut(out, x - dir * 1.9, yr + 0.7, -(d - 1.12), x + dir * 1.3, yr + 0.7, -(d - 1.12), limb(0.06, d), mul3(col, 1.25), 2, 1, kind);
  const by = yr + 2.25;
  yield* tube(out, [x - dir * 2.3, by, z], [x + dir * 3.4, by, z], 0.85, col, s, kind, r, { rib: 1.4 });
  yield* tube(out, [x + dir * 3.4, by, z], [x + dir * 4.3, by, z], 0.92, dark, s, kind, r, { caps: true, capCol: mul3(dark, 1.4) });
  yield* tube(out, [x + dir * 3.85, by + 0.6, z], [x + dir * 3.85, by + 1.75, z], 0.3, dark, s * 0.6, kind, r);
  ell(out, x + dir * 0.9, by + 0.85, z, 0.45, 0.35, 0.42, 1, 0, 0, mul3(col, 1.1), kind);
  ell(out, x - dir * 0.6, by + 0.8, z, 0.32, 0.28, 0.32, 1, 0, 0, mul3(col, 1.05), kind);
  strut(out, x - dir * 2.3, by - 0.55, -(d - 1.05), x + dir * 3.4, by - 0.55, -(d - 1.05), limb(0.07, d), dark, 3, 1, kind);   // running board
  yield* box(out, x - dir * 3.6, yr + 1.3, d, 1, 0, 2.5, 2.6, 2.5, col, s * 0.8, kind, r, {
    colorAt: (f, u, v, c) => (f < 2 && v > 1.2 && v < 2.1 && u > 0.5 && u < 2.0 ? [0.08, 0.07, 0.07] : c),
  });
  yield* box(out, x - dir * 3.6, yr + 3.8, d, 1, 0, 2.9, 2.9, 0.14, mul3(col, 0.8), s * 0.8, kind, r);
  yield* box(out, x + dir * 4.6, yr + 0.85, d, 1, 0, 0.35, 2.6, 0.6, [0.42, 0.14, 0.1], s * 0.6, kind, r);   // buffer beam
}
function* tender(out, x, yr, d, col, r, s) {
  yield* box(out, x, yr + 1.1, d, 1, 0, 6, 2.5, 2.0, mul3(col, 0.92), s, KIND.OTHER, r, { top: [0.12, 0.11, 0.1] });
  bogie(out, x - 1.6, yr, d); bogie(out, x + 1.6, yr, d);
}
function* boxWagon(out, x, yr, d, col, r, s) {
  yield* box(out, x, yr + 1.15, d, 1, 0, 8.5, 2.6, 2.4, col, s, KIND.OTHER, r, {
    colorAt: (f, u, v, c) => (f === 0 && Math.abs(u - 4.25) < 0.9 && v < 2.2 ? (Math.abs(u - 4.25) < 0.8 ? mul3(c, 0.62) : [0.1, 0.08, 0.07]) : c),
  });
  yield* box(out, x, yr + 3.55, d, 1, 0, 8.6, 2.2, 0.25, mul3(col, 0.8), s, KIND.OTHER, r);
  bogie(out, x - 2.9, yr, d); bogie(out, x + 2.9, yr, d);
}
function* oreWagon(out, x, yr, d, col, r, s) {
  yield* box(out, x, yr + 1.1, d, 1, 0, 7, 2.5, 1.5, col, s, KIND.OTHER, r, { top: [0.12, 0.1, 0.09] });
  bogie(out, x - 2.3, yr, d); bogie(out, x + 2.3, yr, d);
}
function* tankWagon(out, x, yr, d, col, r, s) {
  yield* box(out, x, yr + 0.95, d, 1, 0, 8, 2.2, 0.3, [0.14, 0.13, 0.12], s, KIND.OTHER, r);
  yield* tube(out, [x - 3.6, yr + 2.35, -d], [x + 3.6, yr + 2.35, -d], 1.1, mul3(col, 0.85), s, KIND.OTHER, r, { caps: true });
  ell(out, x, yr + 3.55, -d, 0.45, 0.25, 0.45, 1, 0, 0, col, KIND.OTHER);
  bogie(out, x - 2.6, yr, d); bogie(out, x + 2.6, yr, d);
}

// A neon line between two points: a lit tube and its glow at dusk, painted glass by day.
function neon(out, a, b, rn, col, on) {
  if (on) {
    strut(out, ...a, ...b, rn, col, 2, 1, KIND.LIGHT);
    strut(out, a[0], a[1], a[2] + 0.05, b[0], b[1], b[2] + 0.05, rn * 3.5, col, 2, 0.18, KIND.LIGHT);
  } else strut(out, ...a, ...b, rn, mul3(col, 0.62), 2, 1, KIND.BUILDING);
}

// A roadside motel: a long low block of rooms with doors and windows under a walkway roof, an
// office at one end and a tall sign on a pole, its neon lit at dusk.
function* motel(ctx, out, p, r, on) {
  const x = p.x - ctx.x0, d = p.d, y0 = groundY(ctx, x, d) - 0.1, s = sOf(out, d, 0.8), kind = KIND.BUILDING;
  const units = 6 + Math.floor(r() * 5), uw = 3.6, W = units * uw, dep = 8, H = 3.2;
  const wall = [[0.78, 0.7, 0.56], [0.68, 0.76, 0.72], [0.8, 0.66, 0.6], [0.76, 0.74, 0.68]][Math.floor(r() * 4)];
  const door = [[0.22, 0.5, 0.55], [0.62, 0.2, 0.18], [0.7, 0.55, 0.16]][Math.floor(r() * 3)];
  const litRoom = [];
  for (let k = 0; k < units; k++) litRoom.push(on && r() < 0.55);
  yield* box(out, x, y0, d, 1, 0, W, dep, H, wall, s, kind, r, {
    top: [0.46, 0.44, 0.42],
    colorAt: (f, u, v, c) => {
      if (v > H - 0.45) return mul3(door, 1.1);                                // a painted fascia
      if (f !== 0) return c;
      const k = Math.floor(u / uw), fu = u - k * uw;
      if (fu > 0.5 && fu < 1.4 && v < 2.25) return door;
      if (fu > 1.9 && fu < 3.1 && v > 1.0 && v < 2.1) return litRoom[k] ? [1, 0.8, 0.5, true] : GLASS;
      return c;
    },
  });
  // the walkway roof on posts
  yield* box(out, x, y0 + 2.75, d - dep / 2 - 0.9, 1, 0, W, 1.8, 0.16, mul3(wall, 0.85), s, kind, r);
  for (let k = 0; k <= units; k++) strut(out, x - W / 2 + k * uw, y0, -(d - dep / 2 - 1.7), x - W / 2 + k * uw, y0 + 2.75, -(d - dep / 2 - 1.7), limb(0.07, d), [0.7, 0.68, 0.64], 2, 1, kind);
  if (out.due()) yield;
  const side = r() < 0.5 ? -1 : 1, ox = x + side * (W / 2 + 4);
  yield* box(out, ox, y0, d - 1, 1, 0, 6, 7, 4.2, mul3(wall, 0.95), s, kind, r, {
    top: [0.42, 0.4, 0.38],
    colorAt: (f, u, v, c) => (v > 3.7 ? mul3(door, 1.1) : f === 0 && u > 1 && u < 5 && v > 0.9 && v < 2.8 ? (on ? [1, 0.85, 0.6, true] : GLASS) : c),
  });
  // the sign: two posts and a board, a neon border and an arrow pointing down at the office
  const sx = ox + side * 7, sd = d - dep / 2 - 3, sy = y0 + 8.5 + 2 * r(), rp = limb(0.14, d);
  for (const o of [-1.4, 1.4]) strut(out, sx + o, y0, -sd, sx + o, sy, -sd, rp, [0.52, 0.5, 0.48], 3, 1, kind);
  const board = [[0.72, 0.18, 0.14], [0.16, 0.42, 0.46], [0.78, 0.62, 0.2]][Math.floor(r() * 3)];
  yield* box(out, sx, sy, sd, 1, 0, 4.8, 0.5, 2.6, board, s * 0.7, kind, r);
  const nc = [[1, 0.22, 0.4], [0.3, 1, 0.9], [1, 0.75, 0.2]][Math.floor(r() * 3)], rn = limb(0.06, d) * 1.2;
  const zf = -(sd - 0.3), corners = [[sx - 2.2, sy + 0.25], [sx + 2.2, sy + 0.25], [sx + 2.2, sy + 2.35], [sx - 2.2, sy + 2.35]];
  for (let k = 0; k < 4; k++) neon(out, [corners[k][0], corners[k][1], zf], [corners[(k + 1) % 4][0], corners[(k + 1) % 4][1], zf], rn, nc, on);
  // letters, suggested: five short uprights with bars
  for (let k = 0; k < 5; k++) {
    const lx = sx - 1.6 + k * 0.8;
    neon(out, [lx, sy + 0.8, zf], [lx, sy + 1.8, zf], rn * 0.8, [1, 0.95, 0.85], on);
    neon(out, [lx, sy + 1.8, zf], [lx + 0.45, sy + (k % 2 ? 0.8 : 1.8), zf], rn * 0.8, [1, 0.95, 0.85], on);
  }
  const ar = [[sx - side * 0.5, sy - 0.4], [sx - side * 2.5, sy - 2.2], [sx - side * 4.2, sy - 2.6]];
  for (let k = 0; k < 2; k++) neon(out, [ar[k][0], ar[k][1], zf], [ar[k + 1][0], ar[k + 1][1], zf], rn, nc, on);
  // a car or two parked in front of the rooms
  const nc2 = 1 + Math.floor(r() * 2);
  for (let k = 0; k < nc2; k++) yield* car(out, x - W / 2 + (1 + Math.floor(r() * (units - 1))) * uw, y0 + 0.1, d - dep / 2 - 4.5, r() < 0.5 ? 1 : -1, r, s * 0.7, { pickup: r() < 0.4 });
}

// A filling station: a canopy on four columns over two pumps, a kiosk, a price sign on a pole.
function* station(ctx, out, p, r, on) {
  const x = p.x - ctx.x0, d = p.d, y0 = groundY(ctx, x, d) - 0.05, s = sOf(out, d, 0.8), kind = KIND.BUILDING;
  const brand = [[0.7, 0.14, 0.1], [0.14, 0.32, 0.6], [0.2, 0.5, 0.28], [0.78, 0.55, 0.1]][Math.floor(r() * 4)];
  const L = 12, Wd = 7, ch = 4.8;
  for (const a of [-L / 2 + 1.5, L / 2 - 1.5]) for (const b of [-Wd / 2 + 1.2, Wd / 2 - 1.2]) strut(out, x + a, y0, -(d + b), x + a, y0 + ch, -(d + b), limb(0.16, d), [0.72, 0.72, 0.7], 3, 1, kind);
  yield* box(out, x, y0 + ch, d, 1, 0, L, Wd, 0.8, [0.78, 0.78, 0.76], s, kind, r, {
    top: [0.66, 0.66, 0.64],
    colorAt: (f, u, v, c) => (f < 4 && v > 0.2 && v < 0.6 ? brand : c),
  });
  // lights under the canopy at dusk
  if (on) for (let k = 0; k < 4; k++) out(x - L / 2 + 1.5 + k * (L - 3) / 3, y0 + ch - 0.05, -d, 0.5, 0.05, 0.5, 1, 0.95, 0.85, 1, 0, 0, 0, 1, KIND.LIGHT);
  for (const a of [-2.2, 2.2]) {   // the fuel pumps: rigid machines, MOVE.STILL
    yield* box(withMove(out, MOVE.STILL), x + a, y0, d, 1, 0, 0.7, 0.5, 1.7, brand, s * 0.5, kind, r, { top: [0.78, 0.78, 0.76], colorAt: (f, u, v, c) => (v > 1.1 && v < 1.45 ? [0.75, 0.75, 0.72] : c) });
  }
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
  if (r() < 0.7) yield* car(out, x + (r() - 0.5) * 3, y0, d + 1.6, r() < 0.5 ? 1 : -1, r, s * 0.7, { pickup: r() < 0.5 });
}

// A flag on a pole: the cloth flutters (MOVE.FLAG). (x, y) the top of the pole.
function flagOn(out, x, y0, z, H, col, d, ww = 1.0, hh = 0.62) {
  strut(out, x, y0, z, x, y0 + H, z, limb(0.04, d), [0.6, 0.6, 0.58], 2, 1, KIND.OTHER);
  out(x + ww * 0.5, y0 + H - hh * 0.5, z, ww * 0.5, hh * 0.5, 0.03, col[0], col[1], col[2], 1, 0, 0, 0, 1, KIND.OTHER, MOVE.FLAG);
}

// A land-speed record camp: the streamliner on its stand, a support lorry, a canopy, crew, a line
// of timing poles along the course and a line of flags stretching away across the flat.
function* speedcamp(ctx, out, p, r, beat, bo = out) {
  const x = p.x - ctx.x0, d = p.d, y0 = groundY(ctx, x, d), s = sOf(out, d, 0.7);
  const livery = [[0.78, 0.16, 0.1], [0.14, 0.3, 0.7], [0.8, 0.66, 0.08], [0.78, 0.78, 0.76]][Math.floor(r() * 4)];
  const dir = r() < 0.5 ? 1 : -1;
  // the course: a dark guide line along the flat beyond the camp, timing poles beside it
  const cd = d + 16, cl = 600;
  for (let u = -cl / 2; u < cl / 2; u += 3) {
    const px = x + u;
    if (px < -4 || px > ctx.length + 4) continue;
    out(px, groundY(ctx, px, cd) + 0.12, -cd, 1.9, 0.01, 0.35, 0.16, 0.15, 0.15, 1, 0, 0, 0, 1, KIND.GROUND);
  }
  for (let u = -cl / 2; u <= cl / 2; u += 100) {
    const px = x + u, pd = cd - 3, gy = groundY(ctx, px, pd), tp = withMove(out, chorus(Math.floor((p.x + u) / 100)));   // timing poles: a chorus
    strut(tp, px, gy, -pd, px, gy + 4, -pd, limb(0.06, d), [0.75, 0.74, 0.7], 2, 1, KIND.OTHER);
    tp(px, gy + 4.2, -pd, 0.35, 0.3, 0.3, 0.7, 0.14, 0.1, 1, 0, 0, 0, 1, KIND.OTHER);
  }
  // the streamliner: a long slim body tapering to a needle nose and a tail fin (rigid: STILL)
  const L = 10 + 2 * r(), cy = y0 + 0.95, nSeg = 12, out0 = out;
  out = withMove(out, MOVE.STILL);
  shadowDisc(ctx, out, x + 0.5, d + 0.5, L * 0.5, 1.0, r, 0.6);
  for (let k = 0; k < nSeg; k++) {
    const t = (k + 0.5) / nSeg, rad = 0.62 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.55) + 0.05;
    const px = x + dir * (t - 0.5) * L;
    const c = shade(livery, 0, 0.35, 0.9, 0.62, 0.5);
    ell(out, px, cy, -d, (L / nSeg) * 0.75, rad * 0.85, rad, 1, 0, 0, c, KIND.OTHER);
    ell(out, px, cy + rad * 0.55, -(d - rad * 0.3), (L / nSeg) * 0.7, rad * 0.25, rad * 0.5, 1, 0, 0, mul3(livery, 1.18), KIND.OTHER);
  }
  ell(out, x + dir * L * 0.05, cy + 0.42, -d, 0.75, 0.3, 0.35, 1, 0.1, 0, [0.1, 0.12, 0.16], KIND.OTHER);        // canopy
  ell(out, x - dir * L * 0.44, cy + 0.95, -d, 0.6, 0.85, 0.06, -dir, 1.4, 0, livery, KIND.OTHER);                 // tail fin
  strut(out, x - dir * L * 0.45, cy - 0.1, -(d - 0.62), x + dir * L * 0.4, cy - 0.1, -(d - 0.62), limb(0.06, d), [0.8, 0.8, 0.78], 3, 1, KIND.OTHER);   // a racing stripe
  for (const wx of [-0.32, 0.3]) wheel(out, x + dir * wx * L, y0 + 0.36, -(d - 0.5), 0.36, 0, 1, KIND.OTHER);
  if (out.due()) yield;
  // support lorry and a canopy with crew under it
  yield* truck(out, x - dir * (L * 0.5 + 9), y0, d + 5, dir, r, s);
  const tx = x + dir * (L * 0.5 + 7), td = d + 3;
  for (const a of [-1.6, 1.6]) for (const b of [-1.6, 1.6]) strut(bo, tx + a, y0, -(td + b), tx + a, y0 + 2.5, -(td + b), limb(0.05, d), [0.7, 0.7, 0.7], 2, 1, KIND.OTHER);
  yield* box(bo, tx, y0 + 2.5, td, 1, 0, 3.6, 3.6, 0.35, livery, s * 0.6, KIND.OTHER, r);   // the crew's shade answers
  const np = 3 + Math.floor(r() * 3);
  for (let k = 0; k < np; k++) {
    const a = r();
    person(beat, x + (r() - 0.5) * L * 1.3, y0, d - 2.2 - 3 * r(), a < 0.5 ? 1 : -1, 0, r, { hat: r() < 0.5 ? [0.75, 0.72, 0.62] : null });
  }
  // the line of flags stretching away from the line
  const fx = x + dir * (L * 0.5 + 22), fc = [[0.8, 0.2, 0.1], [0.78, 0.78, 0.76], [0.1, 0.1, 0.1]];
  for (let k = 0, fd = d - 25; fd < 275; k++, fd += 14) {
    if (fd < 40) continue;
    const gy = groundY(ctx, fx, fd);
    flagOn(out0, fx + (r() - 0.5) * 0.6, gy, -fd, 3.4, fc[k % 2 ? 1 : 0], fd);
  }
}

// A herd: pronghorn, wild horses, or a coyote trio; grazing, standing, a few walking.
function* herd(ctx, out, p, r, beat) {
  const x = p.x - ctx.x0, d = p.d, t = r();
  // the high flat's own animals as well: llamas (with their herder now and then) and vicunas
  const sp = t < 0.22 ? 'pronghorn' : t < 0.42 ? 'horse' : t < 0.72 ? 'llama' : 'vicuna';
  const n = 5 + Math.floor(r() * 8);
  const dir = r() < 0.5 ? 1 : -1, spread = sp === 'horse' ? 24 : 18;
  for (let k = 0; k < n; k++) {
    const a = r() * 6.283, rr = Math.sqrt(r());
    const px = x + Math.cos(a) * rr * spread, pd = d + Math.sin(a) * rr * spread * 0.4;
    const turn = (r() - 0.5) * 0.7, fx = Math.cos(turn) * (r() < 0.85 ? dir : -dir), fd = Math.sin(turn);
    const col = sp === 'pronghorn' ? jitter([0.66, 0.46, 0.28], r, 0.07) : sp === 'llama' ? jitter(LLAMAS[Math.floor(r() * LLAMAS.length)], r, 0.05)
      : sp === 'vicuna' ? jitter([0.7, 0.5, 0.3], r, 0.04) : jitter(HORSES[Math.floor(r() * HORSES.length)], r, 0.06);
    beast(beat, px, groundY(ctx, px, pd) - 0.03, pd, fx, fd, BEASTS[sp], col, r, { graze: r() < 0.45, socks: sp === 'horse' && r() < 0.3, dark: sp === 'pronghorn' ? [0.2, 0.15, 0.12] : sp === 'llama' ? mul3(col, 0.6) : null });
    if (out.due()) yield;
  }
  if (sp === 'llama' && r() < 0.6) {
    const px = x - dir * (spread + 3), pd = d - 2;
    person(beat, px, groundY(ctx, px, pd), pd, dir, 0, r, { shirt: [0.62, 0.16, 0.2], hat: [0.3, 0.22, 0.16], pack: [0.2, 0.45, 0.55] });
  }
}

// Flamingos standing and feeding in a shallow brine pool.
function* flamingos(ctx, out, p, r, beat) {
  const x = p.x - ctx.x0, d = p.d;
  const Lx = 50 + 40 * r(), Ld = 10 + 6 * r();
  const dens = Math.min(1, Math.sqrt(out.density)), sp = Math.max(0.9, 0.014 * d) / dens;
  const brine = [0.68, 0.7, 0.74], pinkish = [0.76, 0.6, 0.64];
  // (in the wild country's water they need no pool of their own, and a painted one would hide their images)
  const inSheet = floodAmount(worldSeed(ctx), p.x, d) > 0.3;
  for (let u = -Lx / 2; u < Lx / 2 && !inSheet; u += sp * 1.3) {
    const px = x + u;
    if (px < -2 || px > ctx.length + 2) continue;
    const half = Math.sqrt(Math.max(0, 1 - (2 * u / Lx) ** 2)) * Ld / 2;
    for (let v = -half; v < half; v += sp * 0.9) {
      const pd = d + v, e = Math.abs(v) / Math.max(0.1, half);
      let c = mix3(mix3(brine, pinkish, 0.35 + 0.3 * noise1(px * 0.05, 3)), [0.5, 0.46, 0.42], smooth(0.75, 1, e) * 0.6);
      c = jitter(c, r, 0.03);
      out(px, groundY(ctx, px, pd) + 0.18, -pd, sp * 1.0, 0.015, sp * 0.65, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.GROUND);
    }
    if (out.due()) yield;
  }
  const n = 10 + Math.floor(r() * 18), dir = r() < 0.5 ? 1 : -1;
  for (let k = 0; k < n; k++) {
    const u = (r() - 0.5) * Lx * 0.8, half = Math.sqrt(Math.max(0, 1 - (2 * u / Lx) ** 2)) * Ld / 2;
    const px = x + u, pd = d + (r() - 0.5) * half * 1.4;
    const f = r() < 0.8 ? dir : -dir, feed = r() < 0.45;
    flamingo(beat, px, groundY(ctx, px, pd) + 0.15, pd, f, (r() - 0.5) * 0.5, r, { feed, oneLeg: !feed && r() < 0.4 });
    if (out.due()) yield;
  }
}

// A dead tree with vultures in it, more on the posts of a broken fence, and a few circling high.
function* vultures(ctx, out, p, r, beat) {
  const x = p.x - ctx.x0, d = p.d, y0 = groundY(ctx, x, d) - 0.1;
  const wood = [0.42, 0.37, 0.31], H = 6 + 3 * r();
  const perches = [];
  strut(out, x, y0, -d, x + 0.3, y0 + H * 0.55, -d, limb(0.22, d), wood, 3, 1, KIND.TREE);
  const nb = 4 + Math.floor(r() * 3);
  for (let k = 0; k < nb; k++) {
    const by = y0 + H * (0.4 + 0.12 * k), a = r() * 6.283, len = H * (0.35 + 0.25 * r());
    const bx = x + 0.3 * (by - y0) / (H * 0.55), ex = bx + Math.cos(a) * len * 0.8, ey = by + len * (0.45 + 0.4 * r()), ez = -d + Math.sin(a) * len * 0.5;
    strut(out, bx, by, -d, ex, ey, ez, limb(0.12 * (1 - k * 0.1), d), wood, 2, 1, KIND.TREE);
    const mx = lerp(bx, ex, 0.6), my = lerp(by, ey, 0.6), mz = lerp(-d, ez, 0.6);
    strut(out, mx, my, mz, mx + (r() - 0.5) * 1.6, my + 0.8 + r(), mz + (r() - 0.5) * 1.2, limb(0.06, d), wood, 1, 1, KIND.TREE);
    if (r() < 0.6) perches.push([ex * 0.4 + bx * 0.6, ey * 0.4 + by * 0.6 + 0.05, -(ez * 0.4 - d * 0.6)]);
  }
  for (const [px, py, pd] of perches) vulture(beat, px, py, pd, r, false);
  // a broken fence line: posts, a slack top wire, a bird on some posts
  const fd = d - 6, n = 6 + Math.floor(r() * 5), dir = r() < 0.5 ? 1 : -1;
  let prev = null;
  for (let k = 0; k < n; k++) {
    const px = x + dir * (6 + k * 4.2), gy = groundY(ctx, px, fd), lean = (r() - 0.5) * 0.25;
    const top = [px + lean, gy + 1.5, -fd];
    strut(out, px, gy, -fd, ...top, limb(0.07, d), wood, 2, 1, KIND.FENCE);
    if (prev && r() < 0.8) strut(out, prev[0], prev[1] - 0.15, prev[2], top[0], top[1] - 0.15, top[2], limb(0.02, d), [0.3, 0.28, 0.26], 2, 1, KIND.FENCE);
    prev = top;
    if (r() < 0.35) vulture(beat, top[0], top[1], fd, r, false);
  }
  const nc = 3 + Math.floor(r() * 3);
  for (let k = 0; k < nc; k++) vulture(beat, x + (r() - 0.5) * 50, y0 + 22 + 20 * r(), d + (r() - 0.5) * 20, r, true, r() * 6.283);
  if (out.due()) yield;
}

// A columnar cactus: a ribbed trunk and up to four arms, each turning upward.
function cactus(out, x, y0, d, H, rng) {
  const z = -d, R = limb(0.1 + H * 0.035, d), col = jitter([0.3, 0.42, 0.26], rng, 0.08), lit = mul3(col, 1.3), kind = KIND.TREE;
  strut(out, x, y0, z, x, y0 + H, z, R, col, 3, 1, kind);
  strut(out, x - R * 0.45, y0 + H * 0.1, z + R * 0.4, x - R * 0.45, y0 + H * 0.97, z + R * 0.4, R * 0.5, lit, 3, 1, kind);
  ell(out, x, y0 + H, z, R * 1.02, R * 0.8, R * 1.02, 0, 1, 0, col, kind);
  const arms = Math.floor(rng() * 5) - (H < 4 ? 2 : 0);
  for (let k = 0; k < arms; k++) {
    const a = rng() * 6.283, ay = y0 + H * (0.35 + 0.3 * rng()), out1 = 0.6 + 0.6 * rng(), up = H * (0.25 + 0.3 * rng());
    const ca = Math.cos(a), sa = Math.sin(a);
    const ex = x + ca * out1, ez = z + sa * out1 * 0.8;
    strut(out, x, ay, z, ex, ay + 0.3, ez, R * 0.8, col, 1, 1, kind);
    strut(out, ex, ay + 0.15, ez, ex, ay + up, ez, R * 0.8, col, 2, 1, kind);
    ell(out, ex, ay + up, ez, R * 0.8, R * 0.65, R * 0.8, 0, 1, 0, col, kind);
  }
}
// A boulder reaching from y - ry to y + ry (centre y): kit facetRock(), flat facets with hard edges,
// one tone a facet, bare and sun-dried. It was an ellipsoid of splats each about a third of the
// boulder across (s), which made a soft brown puff with no outline. `s` is kept in the signature
// but the facets size their own splats from the distance.
// stacked: a lump standing on another (a pillar), with no ground of its own to sink into or darken.
function* boulder(out, x, y, d, rx, ry, rz, col, s, rng, kind = KIND.ROCK, stacked = false) {
  if (stacked) facetRock(out, x, y - ry, d, rx, ry * 2, rz, { color: col, rng, kind, sink: 0, seat: false, cracks: 0 });
  else facetRock(out, x, y - ry * 0.25, d, rx, ry * 1.25, rz, { color: col, rng, kind, sink: ry * 0.75, cracks: rx > 1 ? 1 : 0 });
  if (out.due()) yield;
}

// A rocky island in the salt, crowned with tall columnar cacti, more of them at its foot.
function* cactusIsland(ctx, out, p, r) {
  const x = p.x - ctx.x0, d = p.d, s = sOf(out, d, 1.0) * (p.band === 'mid' ? 1.4 : 1);
  const Wd = (26 + 26 * r()) * (p.band === 'mid' ? 1.6 : 1), Hm = (5 + 7 * r()) * (p.band === 'mid' ? 1.4 : 1);
  const rocks = [];
  const nr = 5 + Math.floor(r() * 4);
  for (let k = 0; k < nr; k++) {
    const u = (k / (nr - 1) - 0.5) * Wd * 0.8 + (r() - 0.5) * 4;
    const h = Hm * (0.45 + 0.55 * Math.cos((u / Wd) * Math.PI) * (0.7 + 0.4 * r()));
    rocks.push({ x: x + u, d: d + (r() - 0.3) * Wd * 0.25, rx: Wd * (0.14 + 0.08 * r()), ry: h, rz: Wd * (0.14 + 0.1 * r()) });
  }
  const col = jitter([0.5, 0.38, 0.3], r, 0.08);
  // the island's boulders take one pair of groves, alternating along it; its cacti the other pair,
  // each from its place, so on every beat some rock and some cacti lift, never the whole island
  let bk = 0;
  for (const b of rocks) yield* boulder(withMove(out, gPair(0, bk++)), b.x, groundY(ctx, b.x, b.d) - b.ry * 0.25, b.d, b.rx, b.ry, b.rz, jitter(col, r, 0.08), s, r);
  shadowDisc(ctx, out, x + Wd * 0.2, d + Wd * 0.1, Wd * 0.62, Wd * 0.25, r, 0.6);
  const nc = 9 + Math.floor(r() * 12);
  for (let k = 0; k < nc; k++) {
    const b = rocks[Math.floor(r() * rocks.length)];
    const a = r() * 6.283, rr = Math.sqrt(r()) * 0.75;
    const cx = b.x + Math.cos(a) * rr * b.rx, cd = b.d - Math.abs(Math.sin(a)) * rr * b.rz * 0.5;
    const top = groundY(ctx, b.x, b.d) - b.ry * 0.25 + b.ry * Math.sqrt(Math.max(0, 1 - rr * rr)) - 0.3;
    cactus(withMove(out, gPair(1, hw(ctx.x0 + cx, cd, 71))), cx, top, cd, 3.5 + 6 * r(), r);
  }
  for (let k = 0; k < 5; k++) {
    const cx = x + (r() - 0.5) * Wd * 1.5, cd = d - Wd * 0.25 - 4 * r();
    cactus(withMove(out, gPair(1, hw(ctx.x0 + cx, cd, 71))), cx, groundY(ctx, cx, cd) - 0.1, cd, 2.5 + 4 * r(), r);
  }
  if (out.due()) yield;
}

// A radio relay mast: a guyed triangular lattice in red and white bands, microwave dishes near the
// top, guy wires to three anchors, a hut at its foot; a red light at the top after dark.
function* relayMast(ctx, out, p, r, on) {
  const x = p.x - ctx.x0, d = p.d, y0 = groundY(ctx, x, d) - 0.2;
  const H = (34 + 16 * r()) * (p.band === 'mid' ? 1.4 : 1), w = 1.0 + H * 0.012, kind = KIND.BUILDING;
  const rr = Math.max(0.05, 0.0006 * d), bands = 7;
  const red = [0.72, 0.2, 0.15], white = [0.78, 0.78, 0.76];
  const legs = [0, 2.094, 4.189].map((a) => [Math.cos(a + 0.3) * w * 0.58, Math.sin(a + 0.3) * w * 0.58]);
  const P = (k, y) => [x + legs[k][0], y0 + y, -(d + legs[k][1])];
  const sec = Math.max(1.5, w * 1.6), ns = Math.ceil(H / sec);
  for (let j = 0; j < ns; j++) {
    const ya = j * sec, yb = Math.min(H, ya + sec), c = Math.floor((ya / H) * bands) % 2 ? white : red;
    for (let k = 0; k < 3; k++) {
      const k2 = (k + 1) % 3, tone = mul3(c, 0.8 + 0.2 * k);
      strut(out, ...P(k, ya), ...P(k, yb), rr, tone, 1, 1, kind);
      strut(out, ...P(k, ya), ...P(k2, yb), rr * 0.6, tone, 1, 1, kind);
      strut(out, ...P(k, yb), ...P(k2, yb), rr * 0.6, tone, 1, 1, kind);
    }
    if (out.due()) yield;
  }
  // guys: from three heights to three anchors on the ground
  const ga = r() * 6.283, gr = H * 0.55;
  for (const gy of [H * 0.35, H * 0.68, H * 0.97]) {
    for (let k = 0; k < 3; k++) {
      const a = ga + k * 2.094, ax = x + Math.cos(a) * gr, ad = d + Math.sin(a) * gr;
      strut(out, ...P(k, gy), ax, groundY(ctx, ax, ad) + 0.2, -ad, Math.max(0.02, 0.0005 * d), [0.32, 0.32, 0.32], 4, 1, kind);
    }
  }
  // dishes and drums near the top
  const nd = 2 + Math.floor(r() * 3);
  for (let k = 0; k < nd; k++) {
    const a = r() * 6.283, dy = y0 + H * (0.78 + 0.18 * r()), R = 0.9 + 0.6 * r();
    const nx = Math.cos(a), nz = Math.sin(a);
    const cx = x + nx * (w * 0.6 + 0.3), cz = -d + nz * (w * 0.6 + 0.3);
    ell(out, cx, dy, cz, R, R, R * 0.3, -nz, 0, nx, [0.74, 0.74, 0.72], kind);
    ell(out, cx - nx * R * 0.3, dy, cz - nz * R * 0.3, R * 0.7, R * 0.7, R * 0.25, -nz, 0, nx, [0.6, 0.6, 0.58], kind);
  }
  strut(out, x, y0 + H, -d, x, y0 + H + 3, -d, rr * 0.8, white, 1, 1, kind);
  if (on) {
    out(x, y0 + H + 3.1, -d, 0.35, 0.35, 0.35, 1, 0.16, 0.1, 1, 0, 0, 0, 1, KIND.LIGHT);
    out(x, y0 + H + 3.1, -d + 0.1, 1.4, 1.4, 0.6, 1, 0.16, 0.1, 0.2, 0, 0, 0, 1, KIND.LIGHT);
  }
  const s = sOf(out, d, 0.8);
  yield* box(out, x + w + 4, y0 + 0.2, d - 3, 1, 0, 4.2, 3.2, 2.7, [0.64, 0.62, 0.58], s, kind, r, { top: [0.5, 0.5, 0.5], colorAt: (f, u, v, c) => (f === 0 && u > 1.6 && u < 2.6 && v < 2.1 ? [0.3, 0.32, 0.34] : c) });
}

// Nodding pump jacks: a skid, the samson post, the walking beam with its horse head, the pitman
// arms and crank weights, and a storage tank.
function* pumpjacks(ctx, out, p, r) {
  const pj = withMove(out, MOVE.STILL);    // the pumps are rigid machines: nothing on the beat
  const x = p.x - ctx.x0, d = p.d, s = sOf(out, d, 0.8), kind = KIND.BUILDING;
  const col = [[0.22, 0.28, 0.4], [0.7, 0.56, 0.12], [0.52, 0.2, 0.15], [0.3, 0.32, 0.3]][Math.floor(r() * 4)];
  const n = 2 + Math.floor(r() * 3), gap = 26 + 14 * r(), dir = r() < 0.5 ? 1 : -1;
  for (let k = 0; k < n; k++) {
    const px = x + (k - (n - 1) / 2) * gap + (r() - 0.5) * 6, pd = d + (r() - 0.5) * 30, y0 = groundY(ctx, px, pd);
    const rr = limb(0.12, pd), z = -pd, ph = (r() - 0.5) * 0.5;
    shadowDisc(ctx, out, px + 1, pd + 0.5, 4.5, 1.5, r, 0.64);
    yield* box(pj, px, y0, pd, 1, 0, 8, 1.6, 0.45, [0.3, 0.3, 0.3], s, kind, r);
    const pv = [px, y0 + 4.6, z];
    for (const dz of [-0.7, 0.7]) {
      strut(pj, px - 1.2, y0 + 0.4, z + dz, ...pv, rr, mul3(col, 0.9), 3, 1, kind);
      strut(pj, px + 1.0, y0 + 0.4, z + dz, ...pv, rr, mul3(col, 0.8), 3, 1, kind);
    }
    const ca = Math.cos(ph), sa = Math.sin(ph);
    const front = [px + dir * 3.4 * ca, pv[1] - 3.4 * sa * dir * 0 - 3.4 * sa, z], back = [px - dir * 3.0 * ca, pv[1] + 3.0 * sa, z];
    strut(pj, ...back, ...front, limb(0.22, pd), col, 4, 1, kind);
    // the horse head: a curved plate at the front end
    for (let k2 = 0; k2 < 4; k2++) {
      const a0 = -0.9 + k2 * 0.45, a1 = a0 + 0.45;
      strut(pj, front[0] + dir * 0.6 * Math.cos(a0), front[1] + 1.1 * Math.sin(a0), z, front[0] + dir * 0.6 * Math.cos(a1), front[1] + 1.1 * Math.sin(a1), z, limb(0.2, pd), col, 1, 1, kind);
    }
    strut(pj, front[0] + dir * 0.6, front[1] - 1.0, z, px + dir * 3.9, y0 + 0.5, z, limb(0.04, pd), [0.6, 0.6, 0.6], 2, 1, kind);   // the polished rod
    yield* box(pj, px + dir * 3.9, y0, pd, 1, 0, 0.6, 0.6, 0.6, [0.3, 0.3, 0.3], s * 0.5, kind, r);   // wellhead
    // pitman arms down to the cranks, the counterweights and the gearbox
    const ck = [px - dir * 2.6, y0 + 1.4, z];
    for (const dz of [-0.6, 0.6]) {
      strut(pj, back[0], back[1], z + dz, ck[0] + dir * 0.4, ck[1] + 0.3, z + dz, limb(0.07, pd), mul3(col, 0.9), 2, 1, kind);
      ell(pj, ck[0], ck[1], z + dz, 0.9, 0.6, 0.18, 1, 0.4 * dir, 0, [0.2, 0.2, 0.2], kind);
    }
    yield* box(pj, ck[0], y0 + 0.4, pd, 1, 0, 1.4, 1.0, 0.9, mul3(col, 0.8), s * 0.5, kind, r);
    if (out.due()) yield;
  }
  // a storage tank and a flow line
  const tx = x + (n / 2) * gap * 0.7 + 10, td = d + 10, ty = groundY(ctx, tx, td);
  yield* tube(out, [tx, ty, -td], [tx, ty + 5, -td], 3, [0.62, 0.6, 0.56], s, kind, r, { rib: 1.2 });
  ell(out, tx, ty + 5, -td, 3, 0.25, 3, 1, 0, 0, [0.54, 0.52, 0.5], kind);
  strut(out, x, groundY(ctx, x, d) + 0.3, -d, tx - 3, ty + 0.3, -td, limb(0.08, d), [0.3, 0.3, 0.32], 4, 1, kind);
}

// A field of hot springs: low sinter mounds stained orange, pools, and plumes of steam.
function* geysers(ctx, out, p, r) {
  const x = p.x - ctx.x0, d = p.d, big = p.band === 'mid' ? 2.2 : 1, s = sOf(out, d, 0.9);
  const n = 3 + Math.floor(r() * 4);
  for (let k = 0; k < n; k++) {
    const vx = x + (r() - 0.5) * 70 * big, vd = d + (r() - 0.5) * 30 * big, y0 = groundY(ctx, vx, vd);
    const R = (3 + 4 * r()) * big, Hm = (0.8 + 1.6 * r()) * big;
    shadowDisc(ctx, out, vx, vd, R * 1.3, R * 0.6, r, 0.85);
    yield* cone(out, vx, y0 - 0.1, -vd, R, Hm, [0.78, 0.74, 0.66], s, KIND.ROCK, r, { foot: 0.6, footCol: [0.7, 0.44, 0.24] });
    ell(out, vx, y0 + Hm + 0.05, -vd, R * 0.3, 0.05, R * 0.3, 1, 0, 0, [0.3, 0.6, 0.62], KIND.ROCK);
    // the plume: rising, widening and thinning, leaning downwind
    const H = (8 + 18 * r()) * big, np = Math.round(clamp(14 + H * 1.5, 16, 70) * Math.min(1, 0.4 + 0.6 * Math.sqrt(out.density)));
    const lean = 0.25 + 0.3 * r();
    for (let i = 0; i < np; i++) {
      const t = Math.pow((i + r()) / np, 0.8), rad = (0.6 + t * H * 0.25) * (0.8 + 0.4 * r());
      const g = 0.8;
      out(vx + lean * H * t * t + (r() - 0.5) * rad, y0 + Hm + t * H, -(vd + (r() - 0.5) * rad), rad, rad * 0.85, rad, g, g, g * 0.99, 0.5 * (1 - t * 0.75), 0, 0, 0, 1, KIND.OTHER, MOVE.VAPOUR);
    }
    if (out.due()) yield;
  }
}

// Campers: a travel trailer with a striped awning, two folding chairs, the pickup that pulls it,
// one person sitting out and another standing.
function* camper(ctx, out, p, r, beat) {
  out = withMove(out, MOVE.STILL);   // trailer, awning and chairs: rigid (the people answer through beat)
  const x = p.x - ctx.x0, d = p.d, y0 = groundY(ctx, x, d), s = sOf(out, d, 0.7), kind = KIND.OTHER;
  const stripe = [[0.2, 0.45, 0.5], [0.62, 0.3, 0.14], [0.45, 0.2, 0.2], [0.2, 0.3, 0.5]][Math.floor(r() * 4)];
  const body = [0.78, 0.76, 0.7], L = 6.5 + r(), W = 2.4, H = 2.4, on = lit(ctx);
  shadowDisc(ctx, out, x + 0.8, d + 0.8, L * 0.6, 1.6, r, 0.6);
  yield* box(out, x, y0 + 0.5, d, 1, 0, L, W, H, body, s, kind, r, {
    colorAt: (f, u, v, c) => {
      if (v > 0.55 && v < 0.85) return stripe;
      if (f === 0 && v > 1.1 && v < 1.8 && ((u > 0.6 && u < 1.8) || (u > L - 2.2 && u < L - 0.7))) return on ? [1, 0.8, 0.5, true] : GLASS;
      if (f === 0 && u > 2.6 && u < 3.3 && v < 2.0) return mul3(c, 0.7);
      return c;
    },
  });
  for (const side of [-1, 1]) wheel(out, x, y0 + 0.4, -(d + side * 1.25), 0.4, 0, side < 0 ? 1 : -1, kind);
  strut(out, x + L / 2, y0 + 0.6, -d, x + L / 2 + 1.4, y0 + 0.45, -d, limb(0.05, d), [0.3, 0.3, 0.3], 1, 1, kind);
  // awning: from the roof edge sloping down towards the line, on two poles
  const ad = d - W / 2, aw = 2.6, ax0 = x - L / 2 + 0.6, ax1 = x + L / 2 - 1.6;
  yield* panel(out, [ax0, y0 + 0.5 + H - 0.1, -ad], [1, 0, 0], norm3(0, -0.35, 1), ax1 - ax0, aw, s * 0.8,
    (u) => (Math.floor(u / 0.6) % 2 ? stripe : [0.78, 0.76, 0.7]), kind, r);
  const ey = y0 + 0.5 + H - 0.1 - aw * 0.33, ez = -(ad - aw * 0.94);
  for (const px of [ax0, ax1]) strut(out, px, y0, ez, px, ey, ez, limb(0.035, d), [0.6, 0.6, 0.6], 1, 1, kind);
  // two folding chairs, someone in one of them, someone standing
  const chair = [[0.2, 0.35, 0.6], [0.7, 0.25, 0.15], [0.25, 0.5, 0.3]][Math.floor(r() * 3)];
  for (let k = 0; k < 2; k++) {
    const cx = x - 1.5 + k * 1.6, cd = d - W / 2 - 1.8, cy = groundY(ctx, cx, cd), rr = limb(0.03, d);
    for (const o of [-0.3, 0.3]) {
      strut(out, cx - 0.35, cy, -(cd + o), cx + 0.35, cy + 0.6, -(cd + o), rr, [0.6, 0.6, 0.6], 1, 1, kind);
      strut(out, cx + 0.35, cy, -(cd + o), cx - 0.35, cy + 0.6, -(cd + o), rr, [0.55, 0.55, 0.55], 1, 1, kind);
    }
    out(cx, cy + 0.6, -cd, 0.4, 0.05, 0.38, chair[0], chair[1], chair[2], 1, 0, 0, 0, 1, kind);
    ell(out, cx - 0.36, cy + 1.0, -cd, 0.05, 0.4, 0.36, 0.3, 1, 0, chair, kind);
    if (k === 0) person(beat, cx - 0.1, cy, cd, 1, 0, r, { pose: 'sit', seat: 0.46 });
  }
  person(beat, x + 1.8, groundY(ctx, x + 1.8, d - W / 2 - 3), d - W / 2 - 3, -1, 0.2, r, { hat: r() < 0.6 ? [0.7, 0.6, 0.4] : null });
  // the camp after dark: a fire in front of the chairs, a lantern under the awning, the trailer's
  // side and the ground in their light (by day the fire is a ring of stones and two logs)
  campFire(ctx, out, x - 0.4, d - W / 2 - 4.4, on, p.seed);
  if (on) {
    yield* lamp(ctx, out, ax1 - 0.5, ey + 0.25, ad - aw * 0.5, [1, 0.84, 0.55], { size: 0.09, chase: false });
    out(x, y0 + 0.5 + H * 0.45, -(d - W / 2 - 0.06), L * 0.42, H * 0.36, 0.05, 1, 0.74, 0.46, 0.2, 0, 0, 0, 1, KIND.LIGHT);
    glowOn(ctx, out, x, d - W / 2 - 1.6, L * 0.5, 1.5, [1, 0.8, 0.5], 0.16);
  }
  yield* car(out, x + L / 2 + 5.5, y0, d + 0.3, 1, r, s * 0.8, { pickup: true });
}

// A jeep on a dirt track, raising a long plume of dust behind it.
function* jeep(ctx, out, p, r) {
  out = withMove(out, MOVE.STILL);   // the tracks are ground and the dust is VAPOUR: both keep their own
  const x = p.x - ctx.x0, d = p.d, y0 = groundY(ctx, x, d), s = sOf(out, d, 0.7), kind = KIND.OTHER;
  const dir = r() < 0.5 ? 1 : -1, ang = (r() - 0.5) * 0.12;
  // the track: two ruts across the flat
  const trk = (u) => d + Math.sin(u * ang * 0.02) * 10 + u * ang;
  for (let u = -300; u < 300; u += 2.5) {
    const px = x + u;
    if (px < -3 || px > ctx.length + 3) continue;
    const pd = trk(u), c = mul3(flatColor(ctx, ctx.x0 + px, pd, r, { noCells: true }), 0.82);
    for (const o of [-0.8, 0.8]) out(px, groundY(ctx, px, pd + o) + Math.min(0.3, lift(pd) * 0.45), -(pd + o), 1.6, 0.01, 0.22, c[0], c[1], c[2], 0.9, 0, 0, 0, 1, KIND.GROUND);
  }
  const col = [[0.34, 0.38, 0.26], [0.7, 0.62, 0.44], [0.55, 0.16, 0.12], [0.75, 0.74, 0.7]][Math.floor(r() * 4)];
  yield* box(out, x, y0 + 0.55, d, 1, 0, 3.8, 1.8, 0.95, col, s * 0.7, kind, r);
  for (const wx of [-1.25, 1.25]) for (const side of [-1, 1]) wheel(out, x + wx, y0 + 0.42, -(d + side * 0.95), 0.42, 0, side < 0 ? 1 : -1, kind);
  const rb = limb(0.04, d);
  for (const dz of [-0.8, 0.8]) {
    strut(out, x + dir * 0.4, y0 + 1.5, -(d + dz), x + dir * 0.55, y0 + 2.2, -(d + dz), rb, [0.2, 0.2, 0.2], 1, 1, kind);       // windscreen frame
    strut(out, x - dir * 0.8, y0 + 1.5, -(d + dz), x - dir * 0.8, y0 + 2.3, -(d + dz), rb, [0.2, 0.2, 0.2], 1, 1, kind);       // roll bar
  }
  strut(out, x + dir * 0.55, y0 + 2.2, -(d - 0.8), x + dir * 0.55, y0 + 2.2, -(d + 0.8), rb, [0.2, 0.2, 0.2], 1, 1, kind);
  strut(out, x - dir * 0.8, y0 + 2.3, -(d - 0.8), x - dir * 0.8, y0 + 2.3, -(d + 0.8), rb, [0.2, 0.2, 0.2], 1, 1, kind);
  ell(out, x + dir * 0.4, y0 + 1.75, -d, 0.09, 0.4, 0.5, 0, 1, 0, GLASS, kind);
  ell(out, x - dir * 0.2, y0 + 1.95, -(d - 0.4), 0.14, 0.16, 0.14, 0, 1, 0, SKIN[Math.floor(r() * SKIN.length)], KIND.OTHER, 1);
  wheel(out, x - dir * 2.0, y0 + 1.1, -d, 0.4, dir, 0, kind);
  // the dust: rolling up behind the wheels, growing and thinning as it falls back
  const np = Math.round(30 + 30 * Math.min(1, out.density));
  const dust = [0.8, 0.76, 0.68];
  for (let i = 0; i < np; i++) {
    const t = Math.pow((i + r()) / np, 1.2), back = 2 + t * 80, rad = 1.0 + t * 7;
    const px = x - dir * back + (r() - 0.5) * rad, pd = trk(-dir * back) + (r() - 0.5) * rad * 0.8;
    out(px, y0 + rad * 0.6 + t * 3, -pd, rad, rad * 0.75, rad, dust[0], dust[1], dust[2], 0.7 * (1 - 0.7 * t), 0, 0, 0, 1, KIND.OTHER, MOVE.VAPOUR);
  }
  if (out.due()) yield;
}

// An abandoned airstrip: a graded strip with whitewashed tyre markers, a wind sock, the shell of a
// light aircraft and a tin shed.
function* airstrip(ctx, out, p, r, bo = out) {
  const x = p.x - ctx.x0, d = p.d, s = sOf(out, d, 0.7), kind = KIND.OTHER;
  const Ls = 700, dw = 26, dens = Math.min(1, Math.sqrt(out.density));
  const sp = Math.max(1.2, 0.02 * d) / dens;
  for (let u = -Ls / 2; u < Ls / 2; u += sp * 1.4) {
    const px = x + u;
    if (px < -sp || px > ctx.length + sp) continue;
    for (let v = 0; v < dw; v += sp) {
      const pd = d + v + sp / 2, c = jitter(mix3(flatColor(ctx, ctx.x0 + px, pd, r, { noCells: true }), [0.62, 0.57, 0.5], 0.55), r, 0.04);
      out(px, groundY(ctx, px, pd) + 0.16, -pd, sp * 1.0, 0.015, sp * 0.7, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.GROUND);
    }
    if (out.due()) yield;
  }
  for (let u = -Ls / 2; u <= Ls / 2; u += 50) {
    for (const v of [-0.5, dw + 0.5]) {
      const px = x + u, pd = d + v;
      if (px < -2 || px > ctx.length + 2) continue;
      ell(withMove(out, chorus(Math.floor((p.x + u) / 50) + (v > 0 ? 4 : 0))), px, groundY(ctx, px, pd) + 0.3, -pd, 0.55, 0.3, 0.55, 1, 0, 0, [0.8, 0.8, 0.78], kind);   // whitewashed tyres: a chorus
    }
  }
  // the wind sock: a pole and a tapering striped sleeve standing out in the wind
  const wx = x + (r() - 0.5) * 200, wd = d - 6, gy = groundY(ctx, wx, wd);
  strut(out, wx, gy, -wd, wx, gy + 6, -wd, limb(0.06, d), [0.6, 0.6, 0.6], 2, 1, kind);
  for (let k = 0; k < 5; k++) {
    const c = k % 2 ? [0.78, 0.78, 0.76] : [0.8, 0.36, 0.1], rad = 0.42 * (1 - k * 0.12);
    out(wx + 0.35 + k * 0.62, gy + 5.75 - k * 0.12, -wd, 0.34, rad, rad, c[0], c[1], c[2], 1, 0, 0, 0, 1, kind, MOVE.FLAG);
  }
  // the aircraft: a high-wing single, nose turned a little toward the line (rigid: STILL)
  const ao = out;
  out = withMove(out, MOVE.STILL);
  const px = x + (r() - 0.5) * 120, pd = d + 6 + 8 * r(), py = groundY(ctx, px, pd);
  const ha = 0.5 + 0.5 * r(), fx = Math.cos(ha), fd = -Math.sin(ha), F = frame(px, py, pd, fx, fd);
  const pc = [0.78, 0.77, 0.74], trim = [[0.6, 0.15, 0.1], [0.15, 0.25, 0.5]][Math.floor(r() * 2)];
  for (let k = 0; k < 8; k++) {
    const t = (k + 0.5) / 8, rad = 0.62 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.25 + t * 0.85)), 0.6) + 0.12;
    ell(out, ...F(3.6 - t * 7.4, 1.2 + (t > 0.6 ? (t - 0.6) * 0.8 : 0)), 0.55, rad, rad * 0.85, ...F.dir(1, t > 0.6 ? -0.15 : 0), k === 1 ? trim : pc, kind);
  }
  ell(out, ...F(1.6, 1.85), 0.7, 0.32, 0.5, ...F.dir(1, 0.2), GLASS, kind);
  // the wing: a thin flat slab across the fuselage, on two struts
  const wq = quatBasis(...F.dir(0, 0, 1), ...F.dir(1, 0, 0));
  for (let k = -5; k <= 5; k++) {
    const P = F(1.2, 2.35, k * 1.0);
    out(P[0], P[1], P[2], 0.62, 0.85, 0.07, pc[0] * 0.95, pc[1] * 0.95, pc[2] * 0.95, 1, wq[0], wq[1], wq[2], wq[3], kind);
  }
  for (const side of [-1, 1]) strut(out, ...F(1.0, 0.9, side * 0.4), ...F(1.1, 2.3, side * 2.6), limb(0.04, d), pc, 1, 1, kind);
  ell(out, ...F(-3.9, 2.1), 0.55, 0.7, 0.06, ...F.dir(1, 0.8), trim, kind);                                         // fin
  ell(out, ...F(-3.8, 1.5), 0.45, 0.06, 1.5, ...F.dir(1, 0), pc, kind);                                              // tailplane
  for (const side of [-1, 1]) wheel(out, ...F(1.4, 0.32, side * 0.9), 0.32, fd, fx, kind);
  // a tin shed at the end of the strip
  const sx = x + (r() < 0.5 ? -1 : 1) * (Ls / 2 - 20), sd = d - 4;
  void ao;
  yield* box(bo, sx, groundY(ctx, sx, sd) - 0.1, sd - 4, 1, 0, 10, 8, 3.6, [0.56, 0.54, 0.5], s, KIND.BUILDING, r, {
    top: [0.5, 0.36, 0.28], colorAt: (f, u, v, c) => (f === 0 && u > 2.5 && u < 7.5 && v < 3.2 ? [0.14, 0.13, 0.12] : (Math.floor(u / 0.7) % 2 ? mul3(c, 0.92) : c)),
  });
}

// A boat stranded far from any water, leaning on its keel: hull, wheelhouse, a mast.
function* boat(ctx, out, p, r) {
  out = withMove(out, MOVE.STILL);
  const x = p.x - ctx.x0, d = p.d, y0 = groundY(ctx, x, d), s = sOf(out, d, 0.6), kind = KIND.OTHER;
  const L = 10 + 4 * r(), B = 3.2 + 0.6 * r(), Dp = 2.0, dir = r() < 0.5 ? 1 : -1, roll = 0.18 * (r() < 0.5 ? 1 : -1);
  const hull = [[0.2, 0.32, 0.5], [0.62, 0.18, 0.12], [0.74, 0.72, 0.66], [0.22, 0.4, 0.32]][Math.floor(r() * 4)];
  const fz = (z) => z;
  shadowDisc(ctx, out, x + 1, d + 1, L * 0.6, B * 0.7, r, 0.6);
  // hull stations: at each, a section from the keel up to the gunwale on both sides
  const nl = Math.max(6, Math.round(L / s)), cr = Math.cos(roll), sr = Math.sin(roll);
  for (let i = 0; i < nl; i++) {
    const t = (i + 0.5) / nl, bx = x + dir * (t - 0.5) * L;
    const half = (B / 2) * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.85 + 0.12)), 0.5) * (t > 0.85 ? (1 - t) / 0.15 * 0.6 + 0.4 : 1);
    const keel = 0.2 + 0.7 * Math.pow(Math.abs(t - 0.45), 2);
    const na = Math.max(4, Math.round((half * 2 + Dp * 2) / s));
    for (let j = 0; j < na; j++) {
      const a = ((j + 0.5) / na) * Math.PI - Math.PI / 2;            // -90 (near side) .. +90 (far side)
      const lz = Math.sin(a) * half, ly = (1 - Math.cos(a)) * Dp * 0.9;
      const ry = keel + ly * cr - lz * sr, rz = lz * cr + ly * sr;
      const nz = -Math.sin(a), ny = -Math.cos(a) * 0.4;
      if (nz < -0.5) continue;
      const band = ly > Dp * 1.5 ? mul3(hull, 1.1) : ly < Dp * 0.5 ? [0.5, 0.26, 0.17] : hull;
      const c = jitter(shade(band, 0, ny, nz, 0.58, 0.5), r, 0.05);
      out(bx, y0 + ry, -(d + rz), (L / nl) * 0.75, s * 0.75, s * 0.15, c[0], c[1], c[2], 1, 0, 0, Math.sin(roll / 2) * (a < 0 ? 1 : 1) * 0 + 0, 1, kind);
    }
    if (out.due()) yield;
  }
  // the deck seen at the rail, a wheelhouse aft, a mast and a stay
  const gy = y0 + 0.2 + Dp * 0.9 - 0.1;
  yield* panel(out, [x - L * 0.42, gy, -(d - B * 0.42)], [1, 0, 0], [0, 0, -1], L * 0.84, B * 0.84, s, () => [0.56, 0.5, 0.42], kind, r);   // the deck
  yield* box(out, x - dir * L * 0.25, gy - 0.1, d + 0.3, 1, 0, L * 0.25, B * 0.7, 2.0, [0.74, 0.72, 0.66], s, kind, r, {
    colorAt: (f, u, v, c) => (v > 0.9 && v < 1.6 && (f > 1 || u % 1.1 < 0.7) ? GLASS : c),
  });
  const mx = x + dir * L * 0.12;
  strut(out, mx, gy, -(d + 0.3), mx + sr * 7, gy + 7, -(d + 0.3 + sr * 7), limb(0.08, d), [0.5, 0.42, 0.34], 3, 1, kind);
  strut(out, mx + sr * 7, gy + 7, -(d + 0.3 + sr * 7), x + dir * L * 0.5, gy - 0.3, -d, limb(0.02, d), [0.3, 0.3, 0.3], 3, 1, kind);
  strut(out, mx + sr * 4, gy + 4, -(d + 0.3 + sr * 4), mx - dir * 4, gy + 1.2, -(d + 0.3), limb(0.05, d), [0.5, 0.42, 0.34], 2, 1, kind);   // boom
  void fz;
}

// Hikers in file across the flat, packs on their backs.
function* walkers(ctx, out, p, r, beat) {
  const x = p.x - ctx.x0, d = p.d, dir = r() < 0.5 ? 1 : -1;
  const n = 2 + Math.floor(r() * 3), packs = [[0.6, 0.2, 0.12], [0.2, 0.35, 0.55], [0.7, 0.55, 0.15], [0.3, 0.42, 0.3]];
  for (let k = 0; k < n; k++) {
    const px = x - dir * k * (2.6 + 1.5 * r()), pd = d + (r() - 0.5) * 1.5;
    person(beat, px, groundY(ctx, px, pd), pd, dir, 0, r, { pose: 'walk', stride: r(), pack: packs[Math.floor(r() * packs.length)], hat: r() < 0.6 ? [0.72, 0.66, 0.5] : null });
  }
  if (out.due()) yield;
}

// Tufa towers: knobbly pale columns of a vanished lake, standing on the old shoreline terraces.
function* tufa(ctx, out, p, r) {
  const x = p.x - ctx.x0, d = p.d, big = p.band === 'mid' ? 1.8 : 1, s = sOf(out, d, 1.0);
  const col = [0.7, 0.66, 0.58];
  // the shoreline terraces: two or three low steps along the line behind the towers
  for (let k = 0; k < 3; k++) {
    const td = d + 12 * big + k * 9 * big, len = 260 * big;
    for (let j = 0; j < 6; j++) {
      const a = x - len / 2 + (j / 6) * len, b = a + len / 6;
      strut(out, a, groundY(ctx, a, td) + 0.4 + k * 0.5, -td, b, groundY(ctx, b, td) + 0.4 + k * 0.5, -td, Math.max(0.5, 0.005 * d) * big, mul3(DUST, 0.85 - k * 0.05), 3, 1, KIND.GROUND);
      strut(out, a, groundY(ctx, a, td) + 0.05, -(td - 0.8), b, groundY(ctx, b, td) + 0.05, -(td - 0.8), Math.max(0.4, 0.004 * d) * big, mul3(DUST, 0.62), 3, 1, KIND.GROUND);
    }
  }
  const n = 5 + Math.floor(r() * 8);
  for (let k = 0; k < n; k++) {
    const tx = x + (r() - 0.5) * 70 * big, td = d + (r() - 0.5) * 16 * big, y0 = groundY(ctx, tx, td) - 0.3;
    const H = (3 + 8 * r() * r()) * big, w = (1.2 + 1.4 * r()) * big;
    const lumps = Math.max(2, Math.round(H / (w * 0.9))), to = withMove(out, gPair((p.seed >>> 4) + (k >> 1), k));   // towers in turns
    for (let j = 0; j < lumps; j++) {
      const t = (j + 0.5) / lumps, rw = w * (1 - 0.45 * t) * (0.85 + 0.3 * r());
      yield* boulder(to, tx + (r() - 0.5) * w * 0.4, y0 + t * H, td, rw, (H / lumps) * 0.75, rw * 0.9, jitter(col, r, 0.06), s, r, KIND.ROCK, j > 0);
    }
  }
}

// A dust devil: a tall twisting column of dust, widening upward and fading out (MOVE.VAPOUR).
function* dustDevil(ctx, out, p, r) {
  const x = p.x - ctx.x0, d = p.d, y0 = groundY(ctx, x, d), H = (35 + 50 * r()) * (p.big || 1);
  const dust = p.salt ? [0.8, 0.77, 0.72] : [0.74, 0.66, 0.54], np = Math.round(120 * Math.min(1, 0.4 + 0.6 * Math.sqrt(out.density)));
  for (let i = 0; i < np; i++) {
    const t = Math.pow((i + r()) / np, 1.2), y = y0 + t * H, R = 0.8 + t * t * H * 0.12;
    const a = t * 18 + (i % 3) * 2.094 + r() * 0.6, bend = Math.sin(t * 2.5) * H * 0.08;
    const rad = (0.5 + R * 0.35) * (0.8 + 0.4 * r());
    const c = mul3(dust, 0.85 + 0.25 * Math.cos(a));
    out(x + bend + Math.cos(a) * R, y, -(d + Math.sin(a) * R * 0.8), rad, rad * 1.3, rad, c[0], c[1], c[2], 0.42 * (1 - 0.7 * t), 0, 0, 0, 1, KIND.OTHER, MOVE.VAPOUR);
  }
  for (let i = 0; i < 16; i++) {
    const a = r() * 6.283, R = 3 + 6 * r();
    out(x + Math.cos(a) * R, y0 + 0.8 + r(), -(d + Math.sin(a) * R * 0.6), 2.5, 1.5, 2.5, dust[0], dust[1], dust[2], 0.3, 0, 0, 0, 1, KIND.OTHER, MOVE.VAPOUR);
  }
  if (out.due()) yield;
}

// A solar farm in the mid band: rows of dark panels tilted toward the line, inverter huts.
function* solarFarm(ctx, out, p, r) {
  const x = p.x - ctx.x0, d0 = p.d, rows = 8 + Math.floor(r() * 10), Lx = 260 + 360 * r();
  const tilt = 0.75, slant = 5, pitch = 10;
  const q = quatBasis(1, 0, 0, 0, Math.sin(tilt), -Math.cos(tilt));
  const panelC = [0.13, 0.17, 0.28], sky = [0.36, 0.44, 0.58];
  const out0 = out;
  for (let j = 0; j < rows; j++) {
    out = withMove(out0, gPair(1, j));          // the rows of panels answer in turns
    const pd = d0 + j * pitch, s = Math.max(0.8, detail(out, pd, 0.9));
    const nu = Math.ceil(Lx / (s * 1.4)), nv = Math.max(2, Math.ceil(slant / (s * 1.3)));
    for (let i = 0; i < nu; i++) {
      const px = x - Lx / 2 + ((i + 0.5) / nu) * Lx;
      if (px < -s * 2 || px > ctx.length + s * 2) continue;
      const g = groundY(ctx, px, pd);
      for (let v = 0; v < nv; v++) {
        const t = (v + 0.5) / nv;
        const c = mix3(panelC, sky, 0.15 + 0.45 * t * t + 0.1 * (i % 7 === 0 ? 1 : 0));
        out(px, g + 0.8 + Math.sin(tilt) * slant * t, -(pd - Math.cos(tilt) * slant * (0.5 - t)), (Lx / nu) * 0.75, (slant / nv) * 0.72, 0.05, c[0], c[1], c[2], 1, q[0], q[1], q[2], q[3], KIND.BUILDING);
      }
      if (out.due()) yield;
    }
  }
  const s = Math.max(0.8, detail(out, d0, 0.9));
  for (let k = 0; k < 3; k++) {
    const hx = x - Lx / 2 + (k + 0.5) * Lx / 3, hd = d0 - 8;
    yield* box(withMove(out0, gPair(0, k)), hx, groundY(ctx, hx, hd), hd, 1, 0, 6, 3, 3, [0.74, 0.74, 0.72], s, KIND.BUILDING, r);
  }
}

// A lattice pylon of a power line (mid band): four legs drawn in to a waist, bracing on all four
// faces, three cross-arms each side with hanging insulators. Returns the attachment points.
function pylon(out, x, y0, d, H, rng) {
  const kind = KIND.BUILDING, col = [0.56, 0.57, 0.57], rr = Math.max(0.12, 0.0006 * d);
  const foot = H * 0.13, waist = H * 0.035;
  const C = [[-1, -1, 1.1], [1, -1, 0.9], [1, 1, 0.7], [-1, 1, 0.88]];
  const hw = (t) => (t < 0.72 ? foot + (waist - foot) * (t / 0.72) : waist);
  const at = (c, t) => [x + c[0] * hw(t), y0 + t * H, -(d + c[1] * hw(t))];
  for (const c of C) strut(out, ...at(c, 0), ...at(c, 0.72), rr, mul3(col, c[2]), 4, 1, kind);
  for (const c of C) strut(out, ...at(c, 0.72), ...at(c, 1), rr * 0.8, mul3(col, c[2]), 2, 1, kind);
  const tiers = [0, 0.14, 0.27, 0.39, 0.5, 0.6, 0.72, 0.86, 1];
  for (let f = 0; f < 4; f++) {
    const a = C[f], b = C[(f + 1) % 4], k = (a[2] + b[2]) * 0.47;
    for (let i = 0; i + 1 < tiers.length; i++) {
      strut(out, ...at(a, tiers[i + 1]), ...at(b, tiers[i + 1]), rr * 0.6, mul3(col, k), 1, 1, kind);
      strut(out, ...at(a, tiers[i]), ...at(b, tiers[i + 1]), rr * 0.5, mul3(col, k), 1, 1, kind);
      strut(out, ...at(b, tiers[i]), ...at(a, tiers[i + 1]), rr * 0.5, mul3(col, k), 1, 1, kind);
    }
  }
  const pts = [];
  for (const [t, span] of [[0.74, 0.26], [0.86, 0.22], [0.97, 0.18]]) {
    const y = y0 + t * H, sp = span * H;
    for (const side of [-1, 1]) {
      // the arm runs across the line (along d), braced back to the body
      strut(out, x, y, -d, x, y, -(d + side * sp), rr * 0.8, col, 2, 1, kind);
      strut(out, x, y - H * 0.05, -(d + side * waist), x, y, -(d + side * sp), rr * 0.5, col, 1, 1, kind);
      strut(out, x, y, -(d + side * sp), x, y - 2.2, -(d + side * sp), rr * 0.7, [0.46, 0.4, 0.34], 1, 1, kind);
      pts.push([y - 2.2, d + side * sp]);
    }
  }
  strut(out, x, y0 + H, -d, x, y0 + H + H * 0.06, -d, rr * 0.6, col, 1, 1, kind);
  return pts;
}

// A wind turbine (far band): a tapering white tower, the nacelle, three blades facing the line.
function turbine(out, x, y0, d, H, rot) {
  const kind = KIND.BUILDING, w = [0.78, 0.78, 0.77], ws = [0.6, 0.61, 0.63];
  const r0 = Math.max(2.0, 0.0006 * d);
  strut(out, x, y0, -d, x, y0 + H * 0.55, -d, r0 * 1.15, w, 3, 1, kind);
  strut(out, x, y0 + H * 0.55, -d, x, y0 + H, -d, r0 * 0.85, w, 2, 1, kind);
  ell(out, x - 2, y0 + H + 1.5, -d, 6, 2.6, 2.6, 1, 0, 0.3, ws, kind);
  ell(out, x + 3.6, y0 + H + 1.5, -d + 1, 2.2, 2.2, 2.2, 1, 0, 0, w, kind);
  const Lb = H * 0.5;
  for (let k = 0; k < 3; k++) {
    const a = rot + k * 2.094, ca = Math.cos(a), sa = Math.sin(a);
    const hx = x + 3.8, hy = y0 + H + 1.5, hz = -d + 1.5;
    void ca; void sa;
    blade(out, hx, hy, hz, Lb, a, r0 * 0.95, r0 * 0.55, w, 4, KIND.OTHER, MOVE.SPIN);      // they turn
  }
}

// ---------------------------------------------------------------------------------------------
// The high salt flat: harvested cones, flags, salt-block cairns and hotels, the tour convoys
// ---------------------------------------------------------------------------------------------
// These give the bare white flat something nameable that answers every beat. All of it stands 45 to
// 200 m out and is drawn larger than life (cones about 1.5 times, blocks and cairns 1.5 to 2 times),
// or it does not read against salt of nearly its own colour.

// Harvested salt: rows of small white cones heaped to dry, a wet grey ring at each foot and a
// shadow, with a lorry being loaded and two or three diggers. Each cone is a chorus group, the
// groups stepping 3 along a row and 5 from row to row, so on each beat a scatter of cones lifts all
// over the field (never a run of neighbours) and the next beat a different scatter.
function* coneField(ctx, out, p, r) {
  const x = p.x - ctx.x0, d0 = p.d;
  const rows = 3 + Math.floor(r() * 4), gx = 4.2 + 1.6 * r(), gd = 5.5 + 2.5 * r();
  const half = p.ext - 6, n = Math.max(4, Math.floor((2 * half) / gx));
  const wet = [0.56, 0.56, 0.55];
  for (let row = 0; row < rows; row++) {
    const dd = d0 + row * gd, s = Math.max(0.26, sOf(out, dd, 1.0)), stag = row % 2 ? gx * 0.5 : 0;
    for (let k = 0; k < n; k++) {
      const hk = hashInts(p.seed, row, k), u = (hk & 255) / 255, v = ((hk >>> 8) & 255) / 255;
      if (u < 0.08) continue;                                     // a gap where one has been carted away
      const px = x - half + k * gx + stag + (v - 0.5) * 0.8;
      if (px < -3 || px > ctx.length + 3) continue;
      const kR = 0.85 + 0.3 * v, R = 1.25 * kR, H = 1.35 * kR, y0 = groundY(ctx, px, dd);
      shadowDisc(ctx, out, px + R * 0.3, dd + R * 0.3, R * 1.3, R * 0.75, r, 0.6);
      yield* cone(withMove(out, chorus(k * 3 + row * 5)), px, y0 - 0.05, -dd, R, H, jitter(SALT_W, r, 0.015), s, KIND.OTHER, r, { foot: 0.22, footCol: wet, amb: 0.6, sun: 0.5 });
    }
  }
  // the lorry being loaded at one end, and the diggers with their shovels
  const lx = x + (r() < 0.5 ? -1 : 1) * (half + 9), ld = d0 + gd * 0.5, sL = sOf(out, ld, 0.7);
  yield* truck(out, lx, groundY(ctx, lx, ld), ld, r() < 0.5 ? 1 : -1, r, sL, [0.56, 0.36, 0.22], [0.2, 0.32, 0.5]);
  const beat = withMove(out, MOVE.FLASH), nw = 2 + Math.floor(r() * 2);
  for (let k = 0; k < nw; k++) {
    const px = lx + (lx > x ? -1 : 1) * (5 + 6 * k + 2 * r()), pd = d0 - 2.5 + gd * r();
    const py = groundY(ctx, px, pd), f = r() < 0.5 ? 1 : -1;
    person(beat, px, py, pd, f, 0, r, { hat: [0.72, 0.6, 0.38], shirt: [[0.78, 0.48, 0.1], [0.2, 0.3, 0.5], [0.6, 0.18, 0.14]][k % 3] });
    strut(beat, px + f * 0.35, py + 0.05, -(pd - 0.3), px + f * 0.15, py + 1.5, -(pd - 0.3), limb(0.035, pd), [0.4, 0.33, 0.25], 2, 1, KIND.OTHER);   // the shovel
  }
}

// A flag on a pole in two stripes (most of the flags left at the flat's monuments are national
// flags): the cloth flutters (MOVE.FLAG) and is drawn about twice life size.
// The cloth is a grid of small overlapping splats (four along, two down each stripe), not one splat
// a stripe: a single splat shows as a soft lens with no corners.
function flag2(out, x, y0, z, H, c1, c2, d, ww = 1.6, hh = 1.0) {
  strut(out, x, y0, z, x, y0 + H, z, limb(0.07, d), [0.62, 0.62, 0.6], 3, 1, KIND.OTHER);
  const cw = ww / 4, ch = hh / 4;
  for (let j = 0; j < 4; j++) {
    const c = j < 2 ? c1 : c2;
    for (let i = 0; i < 4; i++) out(x + (i + 0.5) * cw, y0 + H - (j + 0.5) * ch, z, cw * 0.62, ch * 0.62, 0.03, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.OTHER, MOVE.FLAG);
  }
}
const FLAGS = [[[0.72, 0.12, 0.1], [0.78, 0.78, 0.76]], [[0.1, 0.24, 0.55], [0.78, 0.7, 0.1]], [[0.12, 0.45, 0.22], [0.78, 0.78, 0.76]],
  [[0.78, 0.66, 0.1], [0.12, 0.45, 0.22]], [[0.78, 0.78, 0.76], [0.1, 0.3, 0.62]], [[0.1, 0.1, 0.1], [0.72, 0.12, 0.1]], [[0.4, 0.62, 0.78], [0.78, 0.78, 0.76]],
  [[0.72, 0.12, 0.1], [0.12, 0.45, 0.22]], [[0.78, 0.42, 0.08], [0.78, 0.78, 0.76]]];

// A block of salt cut from the crust: a box with a darker cut face below and a lit top.
function* saltBlock(out, x, yb, d, ex, ed, L, Wd, Hh, col, s, r) {
  yield* box(out, x, yb, d, ex, ed, L, Wd, Hh, col, s, KIND.BUILDING, r, { top: mul3(col, 1.05), colorAt: (f, u, v, c) => (v < Hh * 0.18 ? mul3(c, 0.86) : c) });
}
// A cairn of salt blocks: three to five courses, each narrower and turned a little from the one
// below, sometimes a small flag on top. One grove group for the whole cairn (the caller's `out`).
function* cairn(ctx, out, x, d, r, flag) {
  const nc = 3 + Math.floor(r() * 3), s = Math.max(0.2, sOf(out, d, 0.8));
  let y = groundY(ctx, x, d) - 0.1, w = 2.4 + 0.6 * r();
  shadowDisc(ctx, out, x + w * 0.35, d + w * 0.3, w * 1.1, w * 0.6, r, 0.6);
  for (let k = 0; k < nc; k++) {
    const a = (r() - 0.5) * 0.5, h = 0.7 + 0.25 * r(), col = jitter(mix3(SALT_W, [0.7, 0.66, 0.6], (k % 2) * 0.35), r, 0.02);
    yield* saltBlock(out, x + (r() - 0.5) * 0.2, y, d, Math.cos(a), Math.sin(a), w, w * 0.8, h, col, s, r);
    y += h; w *= 0.74;
  }
  if (flag) { const fc = FLAGS[Math.floor(r() * FLAGS.length)]; flag2(out, x, y - 0.1, -d, 3.2, fc[0], fc[1], d, 1.3, 0.8); }
}
// A line of cairns marking a way across the flat, one every 22 to 40 m. Neighbours alternate within
// one pair of groves, and every third cairn takes the other pair, so a beat never lights the line
// all together or all dark.
function* cairnLine(ctx, out, p, r) {
  const n = 4 + Math.floor(r() * 5), gap = 22 + 18 * r(), slope = (r() - 0.5) * 0.35;
  for (let k = 0; k < n; k++) {
    const u = (k - (n - 1) / 2) * gap, px = p.x + u, pd = Math.max(42, p.d + u * slope);
    const cr = makeRng(hashInts(p.seed, 7, k));
    if (px - ctx.x0 < -6 || px - ctx.x0 > ctx.length + 6) continue;
    yield* cairn(ctx, withMove(out, gPair(k % 3 === 2 ? 1 : 0, k)), px - ctx.x0, pd, cr, cr() < 0.35);
  }
}

// The flag monument: a ring of flagpoles round a stepped plinth of salt blocks, two or three tour
// jeeps parked by it and their passengers taking pictures. The plinth answers the beat (its own
// grove), the flags fly (FLAG), the people brighten (FLASH), the jeeps are STILL.
function* flagCircle(ctx, out, p, r, beat, bo) {
  const x = p.x - ctx.x0, R = 11 + 4 * r(), cd = p.d + R, s = sOf(out, cd, 0.8);
  const nf = 14 + Math.floor(r() * 8), a0 = r() * 6.283;
  for (let k = 0; k < nf; k++) {
    const a = a0 + (k / nf) * 6.283, px = x + Math.cos(a) * R, pd = cd + Math.sin(a) * R * 0.9;
    const fc = FLAGS[hashInts(p.seed, 3, k) % FLAGS.length];
    flag2(out, px, groundY(ctx, px, pd) - 0.1, -pd, 6.5 + 0.8 * ((k * 7) % 3), fc[0], fc[1], pd);
  }
  // the plinth: two steps and a block standing on end
  let y = groundY(ctx, x, cd) - 0.1;
  for (const [w, h] of [[6.5, 0.8], [4.6, 0.9], [2.0, 2.6]]) { yield* saltBlock(bo, x, y, cd, 1, 0, w, w * (h > 2 ? 0.7 : 0.9), h, jitter(SALT_W, r, 0.02), s, r); y += h; }
  shadowDisc(ctx, out, x + 3, cd + 2, 5, 3, r, 0.62);
  const nj = 2 + Math.floor(r() * 2), side = r() < 0.5 ? -1 : 1;
  for (let k = 0; k < nj; k++) yield* fourByFour(out, x + side * (R + 8 + k * 7), groundY(ctx, x, cd - R - 2), cd - R + 1 + 2 * r(), side, r, sOf(out, cd - R, 0.7));
  const np = 4 + Math.floor(r() * 5);
  for (let k = 0; k < np; k++) {
    const px = x + (r() - 0.5) * R * 2.4, pd = cd - R - 3 - 5 * r();
    person(beat, px, groundY(ctx, px, pd), pd, r() < 0.5 ? 1 : -1, (r() - 0.5) * 0.6, r, { hat: r() < 0.5 ? [0.75, 0.72, 0.62] : null });
  }
}

// A tour jeep of the high flats: a white four-by-four with a tarpaulin-covered load on its roof
// rack and a spare wheel on the tailgate. Rigid: MOVE.STILL.
function* fourByFour(out, x, y0, d, dir, r, s, o = {}) {
  out = withMove(out, MOVE.STILL);
  const kind = KIND.OTHER, col = o.col || [[0.78, 0.78, 0.76], [0.78, 0.78, 0.76], [0.64, 0.64, 0.62], [0.52, 0.16, 0.12], [0.22, 0.3, 0.44]][Math.floor(r() * 5)];
  const L = 4.9, W = 1.95, yb = y0 + 0.48;
  yield* box(out, x, yb, d, 1, 0, L, W, 0.85, col, s, kind, r, { colorAt: (f, u, v, c) => (v < 0.12 ? mul3(c, 0.55) : c) });
  yield* box(out, x - dir * 0.35, yb + 0.85, d, 1, 0, 3.1, W * 0.92, 0.72, col, s * 0.8, kind, r, {
    top: mul3(col, 0.9), colorAt: (f, u, v, c) => (f < 4 && v > 0.1 && v < 0.58 && (f > 1 || (u > 0.15 && u < 2.95 && Math.abs(u - 1.55) > 0.1)) ? GLASS : c),
  });
  const tarp = [[0.18, 0.32, 0.58], [0.7, 0.3, 0.12], [0.22, 0.44, 0.28], [0.62, 0.18, 0.18], [0.7, 0.6, 0.15]][Math.floor(r() * 5)];
  yield* box(out, x - dir * 0.35, yb + 1.6, d, 1, 0, 2.7, 1.6, 0.5, tarp, s * 0.7, kind, r, { top: mul3(tarp, 1.1) });
  for (const wx of [-1.55, 1.5]) for (const side of [-1, 1]) wheel(out, x + wx, y0 + 0.42, -(d + side * (W / 2 + 0.02)), 0.42, 0, side < 0 ? 1 : -1, kind);
  wheel(out, x - dir * (L / 2 + 0.12), yb + 0.45, -d, 0.4, dir, 0, kind);
  // after dark (o.lamps: the chunk's ctx): head lamps and their pool of light on the salt ahead,
  // tail lamps, and the cabin's light through the glass
  if (o.lamps) {
    const fx = x + dir * (L / 2 + 0.03), bx = x - dir * (L / 2 + 0.03);
    for (const side of [-0.62, 0.62]) {
      out(fx, yb + 0.5, -(d + side), 0.09, 0.09, 0.09, 1, 0.97, 0.86, 1, 0, 0, 0, 1, KIND.LIGHT);
      out(bx, yb + 0.52, -(d + side), 0.07, 0.06, 0.07, 1, 0.12, 0.08, 1, 0, 0, 0, 1, KIND.LIGHT);
    }
    out(fx + dir * 0.1, yb + 0.5, -(d - 0.62), 0.5, 0.4, 0.3, 1, 0.97, 0.86, 0.2, 0, 0, 0, 1, KIND.LIGHT);
    out(x - dir * 0.35, yb + 1.2, -(d - W * 0.47), 1.2, 0.2, 0.05, 1, 0.86, 0.6, 0.55, 0, 0, 0, 1, KIND.LIGHT);
    glowOn(o.lamps, out, x + dir * (L / 2 + 5), d, 4.5, 1.5, [1, 0.95, 0.82], 0.2);
    glowOn(o.lamps, out, x + dir * (L / 2 + 12), d, 7, 2.2, [1, 0.95, 0.82], 0.1);
  }
}

// A tour stop: four or five jeeps pulled up in a loose line where their tracks meet, and their
// passengers out on the salt posing for pictures. The tracks fan away across the flat in pairs of
// ruts, so the eye follows them from far out to the convoy.
function* tourStop(ctx, out, p, r, beat) {
  const x = p.x - ctx.x0, d = p.d, nj = 3 + Math.floor(r() * 3), dir = r() < 0.5 ? 1 : -1;
  for (let t = 0; t < nj; t++) {
    // each jeep's track: from far out on the flat, curving in to where it stopped
    const jx = x + (t - (nj - 1) / 2) * (7 + 3 * r()), jd = d + (r() - 0.5) * 4;
    const ang = 0.08 + 0.25 * r(), bend = (r() - 0.5) * 0.002;
    for (let u = 3; u < 420; u += 2.2) {
      const px = jx - dir * u, pd = jd + u * ang + u * u * bend;
      if (pd > 300 || pd < 32) break;
      if (px < -2 || px > ctx.length + 2) continue;
      const c = mul3(flatColor(ctx, ctx.x0 + px, pd, r, { noCells: true }), 0.8), q = quatYaw(-dir * Math.atan(ang + 2 * u * bend));
      for (const o of [-0.8, 0.8]) out(px, groundY(ctx, px, pd + o) + Math.min(0.3, lift(pd) * 0.45), -(pd + o), 1.4, 0.01, Math.max(0.2, 0.002 * pd), c[0], c[1], c[2], 0.9, q[0], q[1], q[2], q[3], KIND.GROUND);
      if (out.due()) yield;
    }
    yield* fourByFour(out, jx, groundY(ctx, jx, jd), jd, dir, r, sOf(out, d, 0.7), { lamps: lit(ctx) && (hashInts(p.seed, 91, t) & 3) !== 0 ? ctx : null });
  }
  const np = 6 + Math.floor(r() * 7);
  for (let k = 0; k < np; k++) {
    const px = x + (r() - 0.5) * nj * 10, pd = d - 4 - 6 * r(), py = groundY(ctx, px, pd);
    person(beat, px, py, pd, r() < 0.5 ? 1 : -1, (r() - 0.5) * 0.8, r, { pose: r() < 0.25 ? 'walk' : 'stand', stride: r(), hat: r() < 0.4 ? [[0.75, 0.72, 0.62], [0.6, 0.2, 0.15], [0.2, 0.3, 0.5]][k % 3] : null });
  }
}

// A hotel built of salt: a long low block of cut salt bricks (a tone a brick, drawn large so the
// coursing reads), a darker plinth, small deep windows, a door, flags along the front and jeeps
// parked outside. The building is the place's grove; the flags fly; the jeeps are still.
function* saltHotel(ctx, out, p, r, beat, bo) {
  const x = p.x - ctx.x0, d = p.d, y0 = groundY(ctx, x, d) - 0.1, s = sOf(out, d, 0.7);
  const W = 26 + 14 * r(), dep = 10, H = 4.2, bw = 1.3, bh = 0.62;
  const brick = (u, v, c) => {
    const row = Math.floor(v / bh), col = Math.floor((u + (row % 2) * bw * 0.5) / bw);
    return mul3(c, 0.9 + 0.16 * ((hashInts(p.seed, row, col) & 255) / 255));
  };
  const win = [0.22, 0.2, 0.18], on = lit(ctx);
  yield* box(bo, x, y0, d, 1, 0, W, dep, H, SALT_W, s, KIND.BUILDING, r, {
    top: [0.7, 0.68, 0.64],
    colorAt: (f, u, v, c) => {
      if (v < 0.5) return mul3(c, 0.72);                                            // the plinth
      if (f === 0) {
        const m = u % 4.2;
        if (Math.abs(u - W / 2) < 0.9 && v < 2.5) return [0.34, 0.24, 0.16];        // the door
        if (m > 1.6 && m < 2.6 && v > 1.4 && v < 2.6) return on && (hashInts(p.seed, 92, Math.floor(u / 4.2)) & 3) !== 0 ? [1, 0.8, 0.5, true] : win;
      }
      return brick(u, v, c);
    },
  });
  // a parapet of single blocks along the roof edge, every other one missing
  for (let u = 0.6; u < W; u += 2.6) yield* saltBlock(bo, x - W / 2 + u, y0 + H, d - dep / 2 + 0.4, 1, 0, 1.2, 0.7, 0.6, SALT_W, s * 0.7, r);
  const nf = 4 + Math.floor(r() * 5);
  for (let k = 0; k < nf; k++) {
    const fx = x - W / 2 + (k + 0.5) * (W / nf), fd = d - dep / 2 - 6, fc = FLAGS[Math.floor(r() * FLAGS.length)];
    flag2(out, fx, groundY(ctx, fx, fd) - 0.1, -fd, 6, fc[0], fc[1], fd);
  }
  // after dark: a string of lamps on a cord along the front, post to post (they chase at the
  // music's tempo, being a row along the line), a lamp over the door, and their light on the salt
  if (on) {
    const ld = d - dep / 2 - 2.2, ly = y0 + 3.3, nl = Math.max(5, Math.round(W / 3.2)), rc = limb(0.015, d);
    for (const px of [x - W / 2, x + W / 2]) strut(out, px, y0, -ld, px, ly + 0.25, -ld, limb(0.05, d), [0.4, 0.36, 0.3], 2, 1, KIND.OTHER);
    strut(out, x - W / 2, ly + 0.22, -ld, x + W / 2, ly + 0.22, -ld, rc, [0.2, 0.2, 0.2], Math.max(4, Math.round(W / 4)), 1, KIND.WIRE);
    for (let k = 0; k < nl; k++) { const lx = x - W / 2 + ((k + 0.5) / nl) * W; yield* lamp(ctx, out, lx, ly - 0.25 * Math.sin(((k + 0.5) / nl) * Math.PI) + 0.15, ld, [1, 0.82, 0.5], { size: 0.085 }); }
    yield* lamp(ctx, out, x, y0 + 2.9, d - dep / 2 - 0.25, [1, 0.86, 0.6], { size: 0.1, chase: false });
    glowOn(ctx, out, x, ld - 1.5, W * 0.5, 3.2, [1, 0.8, 0.5], 0.17);
    // (and on the salt wall: a faint light splat lying on it, or the wall is black under its own lamps)
    out(x, y0 + H * 0.5, -(d - dep / 2 - 0.08), W * 0.42, H * 0.4, 0.05, 1, 0.78, 0.5, 0.17, 0, 0, 0, 1, KIND.LIGHT);
  }
  const nj = 1 + Math.floor(r() * 3);
  for (let k = 0; k < nj; k++) { const jx = x + (r() - 0.5) * W, jd = d - dep / 2 - 10 - 3 * r(); yield* fourByFour(out, jx, groundY(ctx, jx, jd), jd, r() < 0.5 ? 1 : -1, r, sOf(out, jd, 0.7)); }
  const np = 2 + Math.floor(r() * 4);
  for (let k = 0; k < np; k++) { const px = x + (r() - 0.5) * W, pd = d - dep / 2 - 3 - 4 * r(); person(beat, px, groundY(ctx, px, pd), pd, r() < 0.5 ? 1 : -1, 0, r, {}); }
}

// The old telegraph line out on the flat, 70 to 120 m from the track in stretches: crooked poles
// every 60 m with two sagging wires. A pole and the next are a pair of groves (never lit together),
// the stretch after takes the other pair, so in view two or three poles out of five hop and glow on
// each beat. Placed from world x, so poles and wires line up across chunks.
const OLDP = 60;
const oldLineAt = (ws, k) => noise1((k * OLDP) / 7000, ws + 311) > 0.47;
const oldLineD = (ws, k) => { const st = Math.floor((k * OLDP) / 2400); return 72 + 48 * (hashInts(ws, 312, st) / 4294967296); };
function* oldPoleLine(ctx, out) {
  const ws = worldSeed(ctx);
  const k0 = Math.floor((ctx.x0 - 8) / OLDP), k1 = Math.floor((ctx.x0 + ctx.length + 8) / OLDP);
  for (let k = k0; k <= k1; k++) {
    if (!oldLineAt(ws, k)) continue;
    const d = oldLineD(ws, k), x = k * OLDP - ctx.x0, h = hashInts(ws, 313, k) / 4294967296;
    const H = 6.6 + 0.8 * h, lean = (h - 0.5) * 0.12, st = Math.floor((k * OLDP) / 2400);
    yield* telegraphPole(ctx, withMove(out, gPair(st, k)), x, d, { height: H, lean, arms: h < 0.2 ? 1 : 2, rng: worldRng(ctx, 314, k), tilt: h > 0.8 ? 0.25 : 0.04, color: [0.36, 0.29, 0.22] });
    // the wires to the next pole, if it stands at the same distance: chains of short struts
    if (oldLineAt(ws, k + 1) && Math.abs(oldLineD(ws, k + 1) - d) < 0.5) {
      const rr = Math.max(0.018, 0.00045 * d), seg = 10, ay = groundY(ctx, x, d) - 0.3 + H - 0.25;
      for (const dd of [-0.6, 0.6]) {
        for (let sgi = 0; sgi < seg; sgi++) {
          const a = sgi / seg, b = (sgi + 1) / seg, sag = (t) => -1.1 * 4 * t * (1 - t);
          strut(out, x + lean * H + OLDP * a, ay + sag(a), -(d + dd), x + lean * H + OLDP * b, ay + sag(b), -(d + dd), rr, [0.18, 0.17, 0.16], 1, 1, KIND.WIRE);
        }
      }
    }
  }
}

// Salt dust smoking off the flat in a few windy stretches: low drifts of pale haze a metre or two
// high, each a run of long soft puffs along the wind (MOVE.VAPOUR). Sparse, so it reads as weather
// standing on the flat rather than a fog; the engine's storms do the rest.
function* saltDust(ctx, out, n) {
  const ws = worldSeed(ctx), rng = ctx.rng;
  for (const { i, wx0 } of cellsAround(ctx, 120, 50)) {
    const g = noise1(wx0 / 2600, ws + 321);
    if (g < 0.6) continue;
    const r = worldRng(ctx, 322, i), nd = 1 + Math.floor(r() * 3 * smooth(0.6, 0.8, g));
    for (let k = 0; k < nd; k++) {
      const d = 40 + 220 * Math.pow(r(), 1.3), x = wx0 + r() * 120 - ctx.x0, y0 = groundY(ctx, x, d), len = 12 + 30 * r();
      for (let j = 0; j < n; j++) {
        const t = j / n, px = x + t * len, rad = 1.2 + 2.2 * t + r();
        out(px, y0 + 0.3 + rad * 0.35 + t * 0.8, -(d + (r() - 0.5) * 3), rad * 2.4, rad * 0.45, rad, 0.8, 0.79, 0.76, 0.2 * (1 - 0.6 * t), 0, 0, 0, 1, KIND.OTHER, MOVE.VAPOUR);
      }
    }
    if (out.due()) yield;
  }
  void rng;
}

// ---------------------------------------------------------------------------------------------
// Where things stand: one cached list of places per world cell, chosen by stretch
// ---------------------------------------------------------------------------------------------
// The line runs through four kinds of country, each lasting a few kilometres and chosen by a slow
// world noise: salt works and old industry, the roadside, wild country and a speed-record stretch.
// Every near cell (PC metres of line) holds at most one main place and now and then a small one
// (a herd, birds, walkers, a dust devil), so one or two things are in view at a time.
const PC = 760, MC = 3400;
//   kind          works road wild record   dLo   dHi   half-length along x
const NEAR_KINDS = [
  ['saltworks',    3,    0,   0,   0.5,     70,  140,   70],
  ['ponds',        3,    0,   0.4, 0,       33,   40,  130],
  ['pumpjacks',    2,    0.5, 0,   0,       60,  150,   75],
  ['locos',        2,    0.6, 0,   0,       44,   72,   90],
  ['relay',        1.4,  0.6, 0.5, 0,      110,  220,   40],
  ['siding',       1.2,  0.4, 0,   0,     33.5, 33.5,  170],
  ['waterTower',   1,    1.5, 0,   0,       55,  150,   15],
  ['shack',        1,    1.5, 0.5, 0,       60,  200,   20],
  ['geysers',      1,    0,   1.5, 0,       95,  220,   50],
  ['motel',        0,    2.5, 0,   0.5,     70,  130,   45],
  ['station',      0,    2.5, 0,   0.5,     60,  110,   35],
  ['camper',       0,    2,   0.5, 1.5,     50,   95,   15],
  ['jeep',         0,    1.4, 0.5, 1.5,     60,  115,  300],
  ['oldCar',       0.5,  1.5, 0,   1,       45,  150,   10],
  ['windmill',     0.5,  1.5, 1,   0,       48,  130,   12],
  ['walkers',      0,    1,   0.5, 1.5,     50,   85,   10],
  ['vultures',     0,    1,   2,   0,       60,  105,   50],
  ['herd',         0,    2.5, 1,   1,       52,   95,   30],
  ['flamingos',    0.6,  0,   2.5, 0,       55,  100,   45],
  ['cactus',       0,    0,   3,   0,      120,  230,   45],
  ['tufa',         0,    0,   2,   0.5,     90,  200,  130],
  ['boat',         0,    0,   2.5, 0.5,       50,  120,   12],
  ['dustdevil',    0,    1,   0,   1,      130,  250,   20],
  ['rock',         0,    0.5, 1,   0,       50,  230,    6],
  ['speedcamp',    0,    0,   0,   3,       70,  120,  300],
  ['airstrip',     0,    0.5, 0,   2.5,     60,   90,  350],
  ['flags',        0.8,  0.6, 0.3, 1.5,     55,  110,   30],
  ['tourstop',     0.6,  0.8, 1,   1.5,     50,  100,   30],
  ['hotel',        0.8,  1,   0,   0.8,     70,  140,   35],
];
const MINOR = ['herd', 'vultures', 'walkers', 'dustdevil', 'rock', 'oldCar', 'jeep', 'camper', 'tourstop', 'flamingos'];
// The harvested cones and the cairn lines are not places of their own but come with the country,
// in the part of each cell the main place leaves free: [works, road, wild, record] chances.
const CONES_P = [0.85, 0.4, 0.45, 0.6], CAIRNS_P = [0.35, 0.45, 0.6, 0.5];
const MID_KINDS = [
  ['solar',        2,    1.2, 0,   0.6,    340,  650,  330],
  ['relay',        1,    1,   0.6, 0.4,    420, 1000,   60],
  ['cactus',       0.5,  0.6, 2.5, 1,      360, 1000,   90],
  ['tufa',         0,    0,   1.5, 0.6,    350,  700,  240],
  ['geysers',      1,    0,   1,   0,      380,  800,  110],
  ['dustdevil',    0,    0.8, 0,   1,      400,  900,   40],
];
const NEAR_EXT = 360, MID_EXT = 400;

const worlds = new Map();
function world(ctx) {
  const ws = worldSeed(ctx);
  let W = worlds.get(ws);
  if (W) return W;
  W = { ws, near: new Map(), mid: new Map(), raw: new Map() };
  worlds.set(ws, W);
  if (worlds.size > 6) worlds.delete(worlds.keys().next().value);
  return W;
}
// Which country a world x is in: 0 works, 1 roadside, 2 wild, 3 record.
// (It was a slow noise once, and a stretch ran anywhere from 550 m to 8.8 km; now it is the
// stretch of country() above, 1800 m, a little over a minute at line speed.)
function themeAt(ws, wx) { return stretchKind(ws, Math.floor(wx / STRETCH)); }
function pick(list, th, u, avoid) {
  let tot = 0;
  for (const k of list) if (k[0] !== avoid) tot += k[1 + th];
  if (tot <= 0) return null;
  let a = u * tot;
  for (const k of list) { if (k[0] === avoid) continue; a -= k[1 + th]; if (a <= 0 && k[1 + th] > 0) return k; }
  return list.find((k) => k[0] !== avoid && k[1 + th] > 0);
}
// The kind a near cell would get before neighbours are considered (so a cell can avoid repeating
// the one before it without a chain of look-ups).
function rawKind(W, i) {
  let k = W.raw.get(i);
  if (k !== undefined) return k;
  const r = makeRng(hashInts(W.ws, 1201, i));
  const th = themeAt(W.ws, i * PC + PC / 2);
  k = pick(NEAR_KINDS, th, r(), null)[0];
  W.raw.set(i, k);
  return k;
}
function roadNear(W, wx, d, margin) {
  for (let i = Math.floor(wx / RCELL) - 1; i <= Math.floor(wx / RCELL); i++) {
    const rd = roadInWs(W.ws, i);
    if (!rd || wx < rd.sx - 30 || wx > rd.ex + 30) continue;
    const dd = roadD(rd, clamp(wx, rd.sx, rd.ex));
    if (Math.abs(dd - d) < margin) return dd;
  }
  return null;
}
function nearPlacesIn(W, i) {
  let P = W.near.get(i);
  if (P) return P;
  P = [];
  const ws = W.ws, r = makeRng(hashInts(ws, 1202, i));
  const wx0 = i * PC, th = themeAt(ws, wx0 + PC / 2);
  const busy = 0.62 + 0.3 * smooth(0.25, 0.7, noise1(wx0 / 6000, ws + 203));
  const present = r(), u = r(), xf = r(), df = r();
  if (present < busy) {
    const prev = rawKind(W, i - 1);
    const K = pick(NEAR_KINDS, th, u, prev) || NEAR_KINDS[0];
    const x = wx0 + 90 + xf * (PC - 180);
    let d = K[5] + df * (K[6] - K[5]);
    // keep clear of a dirt road and its fences
    if (K[0] !== 'siding') {
      const rd = roadNear(W, x, d, 22 + K[7] * 0.1);
      if (rd != null) d = rd + 26 + K[7] * 0.1 <= K[6] + 40 ? rd + 26 + K[7] * 0.1 : Math.max(K[5] * 0.8, rd - 26 - K[7] * 0.1);
    }
    P.push({ kind: K[0], x, d, seed: hashInts(ws, 1203, i), band: 'near', ext: K[7] });
    // now and then a small thing as well, in the other half of the cell
    if (r() < 0.3) {
      // (only a kind that belongs in this country: flamingos stood in the dry grass otherwise)
      const mk = MINOR.filter((k) => k !== K[0] && NEAR_KINDS.find((q) => q[0] === k)[1 + th] > 0), mn = mk[Math.floor(r() * mk.length)], m = NEAR_KINDS.find((k) => k[0] === mn) || NEAR_KINDS.find((k) => k[0] === 'rock');
      const mx = xf < 0.5 ? wx0 + PC * (0.62 + 0.3 * r()) : wx0 + PC * (0.08 + 0.3 * r());
      const md = m[5] + r() * (m[6] - m[5]);
      if (mk.length && roadNear(W, mx, md, 20) == null) P.push({ kind: m[0], x: mx, d: md, seed: hashInts(ws, 1204, i), band: 'near', ext: m[7] });
    }
  }
  // a field of harvested cones and a line of cairns, wherever they keep clear of what is there
  const free = (x, d, ext, dd) => P.every((q) => Math.abs(q.x - x) > q.ext + ext + 15 || Math.abs(q.d - d) > dd) && roadNear(W, x, d, 24) == null;
  if (r() < CONES_P[th]) {
    const ext = 45 + 55 * r(), x = wx0 + ext + r() * (PC - 2 * ext), d = 45 + 110 * Math.pow(r(), 1.3);
    if (free(x, d, ext, 60)) P.push({ kind: 'cones', x, d, seed: hashInts(ws, 1205, i), band: 'near', ext });
  }
  if (r() < CAIRNS_P[th]) {
    const x = wx0 + 120 + r() * (PC - 240), d = 50 + 90 * r();
    if (free(x, d, 90, 35)) P.push({ kind: 'cairns', x, d, seed: hashInts(ws, 1206, i), band: 'near', ext: 170 });
  }
  if (W.near.size > 4000) W.near.clear();
  W.near.set(i, P);
  return P;
}
function midPlacesIn(W, i) {
  let P = W.mid.get(i);
  if (P) return P;
  P = [];
  const ws = W.ws, r = makeRng(hashInts(ws, 1302, i));
  const wx0 = i * MC, th = themeAt(ws, wx0 + MC / 2);
  if (r() < 0.55) {
    const K = pick(MID_KINDS, th, r(), null);
    if (K) P.push({ kind: K[0], x: wx0 + 400 + r() * (MC - 800), d: K[5] + r() * (K[6] - K[5]), seed: hashInts(ws, 1303, i), band: 'mid', ext: K[7] });
  }
  // a second place in the half of the cell the first leaves, so islands stand at several depths
  const a = r(), u = r(), xf = r(), df = r();
  if (a < 0.5) {
    const K = pick(MID_KINDS, th, u, P.length ? P[0].kind : null);
    const x = P.length && P[0].x < wx0 + MC / 2 ? wx0 + MC * (0.6 + 0.3 * xf) : wx0 + MC * (0.1 + 0.3 * xf);
    if (K) P.push({ kind: K[0], x, d: K[5] + df * (K[6] - K[5]), seed: hashInts(ws, 1304, i), band: 'mid', ext: K[7] });
  }
  // a dust devil far out on the salt now and then: a pale column a hundred metres and more tall
  if (r() < 0.4 && themeAt(ws, wx0 + r() * MC) !== 2) P.push({ kind: 'dustdevil', x: wx0 + r() * MC, d: 900 + 1700 * r(), seed: hashInts(ws, 1305, i), band: 'mid', ext: 60, big: 1.8, salt: true });
  if (W.mid.size > 2000) W.mid.clear();
  W.mid.set(i, P);
  return P;
}

// Power line (mid band) and wind farm (far band): long stretches, world-placed.
const PYL = 330;
function pylonLine(ws) { const h = hashInts(ws, 1401) / 4294967296; return { d: 520 + 380 * h, H: 36 + 10 * h }; }
const pylonAt = (ws, k) => noise1((k * PYL) / 16000, ws + 1402) > 0.68;
const TURB = 340;
function windFarm(ws) { const h = hashInts(ws, 1501) / 4294967296; return { d: 3600 + 1400 * h, H: 84 + 16 * h }; }
const turbineAt = (ws, k) => noise1((k * TURB) / 21000, ws + 1502) > 0.7 && hashInts(ws, 1503, k) % 5 !== 0;

// How each place answers the beat. `bo` is the place's own grove group (pair from its seed, one of
// the pair from its place along the line), for its buildings, towers and sheds; parts that take
// turns within a place (wagons, piles, cacti, towers) are tagged where they are drawn. Vehicles
// and machines are MOVE.STILL inside car(), truck() and the rest; people and animals go to `beat`
// (MOVE.FLASH); flags, plumes and dust keep their own classes (withMove lets them).
function* drawPlace(ctx, out, p) {
  const r = makeRng(p.seed), beat = withMove(out, MOVE.FLASH), on = lit(ctx), x = p.x - ctx.x0;
  const pair = (p.seed >>> 5) & 1, bo = withMove(out, gPair(pair, Math.floor(p.x / 97)));
  switch (p.kind) {
    case 'saltworks': yield* saltworks(ctx, out, p, r, bo); break;
    case 'ponds': yield* ponds(ctx, bo, p, r); break;
    case 'pumpjacks': yield* pumpjacks(ctx, bo, p, r); break;
    case 'locos': yield* locos(ctx, out, p, r); break;
    case 'relay': yield* relayMast(ctx, bo, p, r, on); break;
    case 'siding': yield* siding(ctx, out, x, p.d, 70 + 90 * r(), r); break;
    case 'waterTower': yield* waterTower(ctx, bo, x, p.d, r); break;
    case 'shack': yield* shack(ctx, bo, x, p.d, r, on); break;
    case 'geysers': yield* geysers(ctx, out, p, r); break;
    case 'motel': yield* motel(ctx, bo, p, r, on); break;
    case 'station': yield* station(ctx, bo, p, r, on); break;
    case 'camper': yield* camper(ctx, out, p, r, beat); break;
    case 'jeep': yield* jeep(ctx, out, p, r); break;
    case 'oldCar': yield* oldCar(ctx, out, x, p.d, r); break;
    case 'windmill': yield* windmill(ctx, bo, x, p.d, r); break;
    case 'walkers': yield* walkers(ctx, out, p, r, beat); break;
    case 'vultures': yield* vultures(ctx, bo, p, r, beat); break;
    case 'herd': yield* herd(ctx, out, p, r, beat); break;
    case 'flamingos': yield* flamingos(ctx, out, p, r, beat); break;
    case 'cactus': yield* cactusIsland(ctx, out, p, r); break;
    case 'tufa': yield* tufa(ctx, out, p, r); break;
    case 'boat': yield* boat(ctx, out, p, r); break;
    case 'dustdevil': yield* dustDevil(ctx, out, p, r); break;
    case 'rock': { const rr = 1.5 + 2.5 * r(); yield* boulder(bo, x, groundY(ctx, x, p.d) + rr * 0.15, p.d, rr * 1.2, rr * 0.7, rr, jitter([0.48, 0.38, 0.3], r, 0.12), sOf(out, p.d, 0.9), r); shadowDisc(ctx, out, x + rr * 0.5, p.d + rr * 0.3, rr * 1.4, rr * 0.7, r); break; }
    case 'speedcamp': yield* speedcamp(ctx, out, p, r, beat, bo); break;
    case 'airstrip': yield* airstrip(ctx, out, p, r, bo); break;
    case 'solar': yield* solarFarm(ctx, out, p, r); break;
    case 'cones': yield* coneField(ctx, out, p, r); break;
    case 'flags': yield* flagCircle(ctx, out, p, r, beat, bo); break;
    case 'tourstop': yield* tourStop(ctx, out, p, r, beat); break;
    case 'hotel': yield* saltHotel(ctx, out, p, r, beat, bo); break;
    case 'cairns': yield* cairnLine(ctx, out, p, r); break;
    default: break;
  }
}
// Low things on the flat (ponds, herds, the airstrip...) would vanish behind the scrub: the scrub is
// thinned over them and in front of them, so they show from the train.
const CLEAR = { cones: [-8, 45], flags: [-16, 34], tourstop: [-14, 8], hotel: [-24, 8], cairns: [-12, 12], ponds: [-6, 75], airstrip: [-12, 34], flamingos: [-14, 10], herd: [-18, 14], walkers: [-12, 6], camper: [-12, 8], speedcamp: [-16, 24], jeep: [-10, 8], locos: [-10, 9], oldCar: [-8, 4], boat: [-8, 6], saltworks: [-10, 30], station: [-8, 6], motel: [-10, 6], pumpjacks: [-20, 20], vultures: [-10, 4], geysers: [-15, 15], tufa: [-10, 20] };
function clearZones(ctx) {
  const W = world(ctx), Z = [];
  for (const { i } of cellsAround(ctx, PC, NEAR_EXT + PC)) {
    for (const p of nearPlacesIn(W, i)) {
      const c = CLEAR[p.kind];
      if (!c) continue;
      const ex = Math.min(p.ext, 90) + 10;
      if (p.x + ex < ctx.x0 || p.x - ex > ctx.x0 + ctx.length) continue;
      Z.push({ xa: p.x - ex, xb: p.x + ex, da: p.d + c[0], db: p.d + c[1], front: p.d * 0.55 });
    }
  }
  return Z;
}
function cleared(Z, wx, d, rng) {
  for (const z of Z) {
    if (wx < z.xa || wx > z.xb) continue;
    if (d >= z.da && d <= z.db) return true;
    if (d >= z.front && d < z.da && rng() < 0.75) return true;
  }
  return false;
}
function* places(ctx, out, band) {
  const W = world(ctx);
  const [C, ext, fn] = band === 'near' ? [PC, NEAR_EXT, nearPlacesIn] : [MC, MID_EXT, midPlacesIn];
  for (const { i } of cellsAround(ctx, C, ext + C)) {
    for (const p of fn(W, i)) {
      if (p.x + p.ext + 20 < ctx.x0 || p.x - p.ext - 20 > ctx.x0 + ctx.length) continue;
      const n0 = out.n;
      yield* drawPlace(ctx, out, p);
      if (ctx.onPlace) ctx.onPlace(p, out.n - n0, out.n, out.limit);   // for checks: splats per place
    }
  }
}
function* powerLine(ctx, out) {
  const ws = worldSeed(ctx), L = pylonLine(ws);
  const k0 = Math.floor((ctx.x0 - 40) / PYL), k1 = Math.floor((ctx.x0 + ctx.length + 40) / PYL);
  for (let k = k0; k <= k1; k++) {
    if (!pylonAt(ws, k)) continue;
    const x = k * PYL - ctx.x0, y0 = groundY(ctx, x, L.d) - 0.3;
    const pts = pylon(withMove(out, gPair(1, k)), x, y0, L.d, L.H, null);   // pylons in turns, one and the next
    // conductors to the next pylon, sagging: chains of short struts
    if (pylonAt(ws, k + 1)) {
      const x2 = x + PYL, rr = Math.max(0.1, 0.0005 * L.d), seg = 16;
      for (const [y, dd] of pts) {
        for (let s = 0; s < seg; s++) {
          const a = s / seg, b = (s + 1) / seg, sag = (t) => -9 * 4 * t * (1 - t);
          strut(out, lerp(x, x2, a), y + sag(a), -dd, lerp(x, x2, b), y + sag(b), -dd, rr, [0.3, 0.3, 0.3], 1, 1, KIND.WIRE);
        }
      }
    }
    if (out.due()) yield;
  }
}
function* windTurbines(ctx, out) {
  const ws = worldSeed(ctx), F = windFarm(ws);
  const k0 = Math.floor((ctx.x0 - 60) / TURB), k1 = Math.floor((ctx.x0 + ctx.length + 60) / TURB);
  for (let k = k0; k <= k1; k++) {
    if (!turbineAt(ws, k)) continue;
    const h = hashInts(ws, 1504, k) / 4294967296, wx = k * TURB + (h - 0.5) * 60, d = F.d + (h - 0.5) * 300;
    turbine(withMove(out, gPair(0, k)), wx - ctx.x0, groundY(ctx, wx - ctx.x0, d) - 1, d, F.H * (0.95 + 0.1 * h), h * 6.283);   // towers in turns (the blades keep turning)
    if (out.due()) yield;
  }
}

// ---------------------------------------------------------------------------------------------
// Bands
// ---------------------------------------------------------------------------------------------
const dials = (ctx) => ctx.dials || {};
const night = (ctx) => ctx.hour != null && (ctx.hour >= 19.5 || ctx.hour < 5.5);

function* trackside(ctx, emit) {
  ctx = levelled(ctx);
  const out = makeOut(ctx, emit, { zMargin: 1, detailK: 1.2 });
  const N = ctx.count;
  const wsd = worldSeed(ctx);
  out.limit = N * 0.6;
  // the pole line: rhythm. Posts at exactly k * beatMetres of world x with wires sagging between.
  yield* poleLine(ctx, out, 13.0);
  // tyre tracks and the cracked crust
  yield* tyreTracks(ctx, out);
  // mile markers, sleepers, signs
  for (const { i, wx0 } of cellsAround(ctx, 1609, 5)) {
    const x = wx0 + 805 - ctx.x0;
    if (x > -5 && x < ctx.length + 5) yield* mileMarker(ctx, withMove(out, gPair(0, i)), x, 8.2);
  }
  // the stacks and signs answer in turns: a stack takes one pair, a sign the other
  for (const { i, wx0 } of cellsAround(ctx, 90, 6)) {
    const r = worldRng(ctx, 21, i);
    if (r() < 0.2) yield* sleeperStack(ctx, withMove(out, gPair(1, i)), wx0 + r() * 90 - ctx.x0, 9 + 7 * r(), r);
    else if (r() < 0.06) yield* rustSign(ctx, withMove(out, gPair(0, i)), wx0 + r() * 90 - ctx.x0, 8.5 + 2 * r(), r);
  }
  // scrub and tumbleweed, in stretches
  for (const { i, wx0 } of cellsAround(ctx, 8, 4)) {
    const dens = smooth(0.35, 0.75, noise1(wx0 / 320, wsd + 43));
    const r = worldRng(ctx, 17, i);
    // by country: tussocks crowd the steppe, the white salt is bare, nothing grows in the water
    const cw = country(wsd, wx0, 0), wSt = cw[1], wWh = cw[3];
    // the steppe's bunch grass comes right up to the line: two or three more tussocks a cell
    if (wSt > 0.1) {
      const r2 = worldRng(ctx, 18, i);
      for (let q = 0; q < 3; q++) {
        const d = 7.5 + 22 * r2(), wx = wx0 + r2() * 8, w = 0.5 + 0.7 * r2(), h = 0.45 + 0.6 * r2(), ci = Math.floor(r2() * 3);
        if (r2() < wSt * 0.85) yield* tussock(ctx, out, wx - ctx.x0, d, w, h * 1.25, r2, STRAW[ci]);
      }
    }
    if (r() > (0.1 + 0.6 * dens) * (1 - 0.95 * wWh) + 0.6 * wSt) continue;
    const d = 8 + 22 * Math.pow(r(), 1.4), wx = wx0 + r() * 8;
    if (floodAmount(wsd, wx, d) > 0.3) continue;
    if (r() < 0.12) yield* tumbleweed(ctx, out, wx - ctx.x0, d, 0.4 + 0.3 * r(), r);
    else {
      const w = 0.9 + 1.3 * r(), h = 0.5 + 0.6 * r(), ci = Math.floor(r() * SHRUBS.length), straw = r() < 0.75 * wSt;
      if (straw) yield* tussock(ctx, out, wx - ctx.x0, d, w * 0.8, h * 1.5, r, STRAW[ci % STRAW.length]);
      else yield* shrub(ctx, out, wx - ctx.x0, d, w, h, r, 6, SHRUBS[ci], gPair(ci, i));
    }
  }
  // crust cracks
  out.limit = N * 0.75;
  yield* cracks(ctx, out, { S: TIER_S[0], salt: 900, dLo: 6.5, dHi: 30 + 1 });
  out.limit = N * 0.85;
  yield* streaks(ctx, out, Math.round(N * 0.09));
  // glints on the wild country's water
  if (wildNear(wsd, ctx.x0, ctx.x0 + ctx.length)) yield* glints(ctx, out, Math.round(N * 0.012));
  // ground: ballast and cess (mostly below the window), then the flat
  const rest = out.left();
  yield* fillGround(ctx, out, {
    n: Math.round(rest * 0.03), dNear: 2.5, dFar: 4.4, power: 0, cover: 3.5, slope: false,
    color: (wx, d, rng) => (d < 3.4 ? jitter(PAL.ballast, rng, 0.25) : jitter([0.42, 0.38, 0.32], rng, 0.2)),
  });
  yield* fillGround(ctx, out, {
    n: Math.round(rest * 0.07), dNear: 4.6, dFar: 7.4, power: 0, cover: 4, slope: false, flat: 0.4,
    color: (wx, d, rng) => jitter(mix3([0.55, 0.5, 0.42], [0.62, 0.56, 0.46], noise2(wx / 3, d, wsd)), rng, 0.15),
  });
  yield* fillGround(ctx, veilOut(out, 4.5), {
    dNear: 7.2, dFar: ctx.zFar + 1, power: 1.3, cover: 4.5, slope: false, maxR: 0.025,
    color: (wx, d, rng) => flatColor(ctx, wx, d, rng),
  });
}

function* near(ctx, emit) {
  ctx = levelled(ctx);
  const out = mirrorOut(makeOut(ctx, emit, { detailK: 1.2 }), ctx, { low: true });
  const N = ctx.count;
  const dz = dials(ctx);
  const wsd = worldSeed(ctx);
  out.limit = N * 0.7;
  // roads and fences
  yield* roads(ctx, out, ctx.zNear, ctx.zFar);
  yield* roadFences(ctx, out, ctx.zNear, ctx.zFar);
  // the places: salt works, motels, herds, wrecks and the rest, one or two at a time (see world()),
  // with the harvested cones and cairn lines between them
  yield* places(ctx, out, 'near');
  // the old telegraph line out on the flat, in stretches
  yield* oldPoleLine(ctx, out);
  // level 1 (logic): the same water tower again and again, a little more wrong each time
  if (dz.logic > 0) {
    const P = 520;
    for (const { i, wx0 } of cellsAround(ctx, P, 20)) {
      if (noise1(wx0 / 3000, wsd + 123) > 0.2 + dz.logic * 1.5) continue;
      const wrong = (((i % 5) + 5) % 5) / 4;
      yield* waterTower(ctx, withMove(out, gPair(1, i)), wx0 + P * 0.5 - ctx.x0, 78, worldRng(ctx, 778), wrong * Math.min(1, dz.logic * 2.5), 1 + 0.06 * wrong);
    }
  }
  // isolated rocks
  for (const { i, wx0 } of cellsAround(ctx, 70, 6)) {
    const r = worldRng(ctx, 33, i);
    if (r() > 0.28) continue;
    const d = 35 * Math.pow(8.5, r());
    const x = wx0 + r() * 70 - ctx.x0;
    const rr = 0.5 + 1.4 * r();
    yield* boulder(withMove(out, cGroup(i * 8 + 5)), x, groundY(ctx, x, d) + rr * 0.15, d, rr, rr * 0.62, rr * 0.9, jitter([0.5, 0.4, 0.32], r, 0.15), Math.max(rr * 0.35, sOf(out, d, 1.1)), r);   // stones: a chorus
  }
  // crust cracks: two tiers, thinning outward
  const zones = clearZones(ctx);
  out.limit = N * 0.7 + N * 0.12;
  yield* cracks(ctx, out, { S: TIER_S[1], salt: 901, dLo: 30, dHi: 175, stepK: 1.2, zones });
  out.limit = N * 0.7 + N * 0.18;
  yield* cracks(ctx, out, { S: TIER_S[2], salt: 902, dLo: 150, dHi: 330, stepK: 1.5 });
  // scrub: creosote and sage, thinning with distance (density falls as d^-0.6), clustered by world noise
  const nS = Math.round(N * 0.07);
  const rng = ctx.rng;
  out.limit = N * 0.88;
  const A = Math.pow(ctx.zNear, 0.4), B = Math.pow(ctx.zFar, 0.4);
  // (by country: the steppe is thick with bunch grass, the white salt bare, the water empty)
  const steppeHere = Math.max(country(wsd, ctx.x0, 0)[1], country(wsd, ctx.x0 + ctx.length, 0)[1]);
  for (let k = 0, nK = Math.round(nS * (1 + 1.6 * steppeHere)); k < nK; k++) {
    const d = Math.pow(A + rng() * (B - A), 1 / 0.4);
    const x = rng() * ctx.length, wx = ctx.x0 + x;
    const cl = noise2(wx / 150, d / 150, wsd + 61);
    const cw = country(wsd, wx, d), wSt = cw[1], wWh = cw[3];
    if (rng() > (0.25 + 1.5 * cl * cl) * (1 - 0.96 * wWh) + 0.7 * wSt) continue;
    if (zones.length && cleared(zones, wx, d, rng)) continue;
    if (waterAmount(wsd, wx, d) > 0.3) continue;
    const ci = Math.floor(rng() * SHRUBS.length);
    if (rng() < 0.75 * wSt) {
      const sz = 0.6 + 1.0 * rng(), sh = 0.6 + 0.7 * rng();
      // (blades inside 170 m; further off a tussock is a speck and stays one)
      if (d < 170) yield* tussock(ctx, out, x, d, sz, sh * 1.2, rng, STRAW[ci % STRAW.length]);
      else yield* shrub(ctx, out, x, d, sz, sh, rng, 1, STRAW[ci % STRAW.length], gPair(ci, hw(wx, d, 61)));
      continue;
    }
    const sz = 0.7 + 1.5 * rng(), sh = 0.35 + 0.5 * rng();
    // each colour of bush a pair of groves (even colours one pair, odd the other), each bush one of
    // its pair from its place: the bushes of a patch answer half at a time, neighbours in turn
    yield* shrub(ctx, out, x, d, sz, sh, rng, d < 90 ? 6 : d < 170 ? 3 : 1, SHRUBS[ci], gPair(ci, hw(wx, d, 61)));
  }
  // salt dust smoking off the flat in the windy stretches
  out.limit = N * 0.9;
  yield* saltDust(ctx, out, Math.max(4, Math.round(9 * Math.sqrt(out.density))));
  if (wildNear(wsd, ctx.x0, ctx.x0 + ctx.length)) yield* glints(ctx, out.raw || out, Math.round(N * 0.022));
  yield* fillGround(ctx, veilOut(out, 3.2), { power: 1.4, cover: 3.2, slope: false, maxR: 0.03, color: (wx, d, rng) => flatColor(ctx, wx, d, rng) });
}

function* mid(ctx, emit) {
  ctx = levelled(ctx);
  const out = mirrorOut(makeOut(ctx, emit, { detailK: 1.5 }), ctx);
  const N = ctx.count;
  const dz = dials(ctx);
  const wsd = worldSeed(ctx);
  out.limit = N * 0.78;
  yield* roads(ctx, out, ctx.zNear, ctx.zFar);
  // buttes and mesas in groups: cells of 1100 m of x, gated by a slow world noise so there are gaps
  const CELL = 1100;
  for (const { i, wx0 } of cellsAround(ctx, CELL, 450)) {
    const r = worldRng(ctx, 91, i);
    const present = r(), cx = r(), cd = r(), kind = r();
    const sparse = noise1(wx0 / 5200, wsd + 95);
    if (present > 0.12 + 0.75 * smooth(0.3, 0.6, sparse)) continue;
    const d = 380 * Math.pow(7.2, cd), wx = wx0 + cx * CELL;
    const gseed = Math.floor(r() * 1e6);
    const scaleK = d / 1500;
    // a main mesa
    const w = (120 + 260 * r()) * (0.5 + scaleK), h = (45 + 95 * r() * r()+ 30 * r()) * (0.7 + 0.7 * scaleK);
    // (a mesa with an image in the wild country's water is drawn twice: each time on fewer splats,
    // or the mesas would leave nothing for the places drawn after them)
    const maxN = (out.seen && out.seen(wx, d) ? 3900 : 6000) * out.density;
    if (dz.topology > 0 && r() < dz.topology * 0.6) {
      // floating mesa: lifted well above the flat, scree hanging below
      yield* mesa(ctx, out, wx - ctx.x0, d, { w: w * 0.7, h: h * 1.1, rng: r, seed: gseed, maxN, float: true, lift: 110 + 260 * r() * dz.topology, kind: KIND.SURREAL, tint: [0.62, 0.56, 0.62], tintAmt: 0.25 * smooth(500, 3000, d) });
    } else {
      yield* mesa(ctx, out, wx - ctx.x0, d, { w, h, rng: r, seed: gseed, maxN, tint: [0.62, 0.56, 0.62], tintAmt: 0.25 * smooth(500, 3000, d) });
    }
    // satellites: buttes and a spire or two
    const nb = Math.floor(r() * 4);
    for (let b = 0; b < nb; b++) {
      const bw = 30 + 70 * r(), bh = h * (0.5 + 0.8 * r());
      yield* mesa(ctx, out, wx + (r() - 0.5) * 1000 - ctx.x0, d * (0.85 + 0.3 * r()), { w: bw, h: bh, dep: bw, rng: r, seed: Math.floor(r() * 1e6), maxN, skirt: 0.35, tint: [0.62, 0.56, 0.62], tintAmt: 0.25 * smooth(500, 3000, d) });
    }
    void kind;
  }
  // level 1 (scale): a needle of impossible height
  if (dz.scale > 0) {
    for (const { i, wx0 } of cellsAround(ctx, 6000, 200)) {
      const r = worldRng(ctx, 97, i);
      if (r() > 0.55 * dz.scale) continue;
      yield* mesa(ctx, out, wx0 + r() * 6000 - ctx.x0, 1100 + 1200 * r(), { w: 90 + 60 * r(), h: 600 + 900 * dz.scale * r(), rng: r, seed: Math.floor(r() * 1e6), kind: KIND.SURREAL, maxN: 1400 * out.density, skirt: 0.2, tint: [0.62, 0.56, 0.62], tintAmt: 0.2, move: MOVE.SOLID });
    }
  }
  // places out on the flat, and the power line striding along it
  yield* places(ctx, out, 'mid');
  yield* powerLine(ctx, out);
  // dunes and alluvial fans at the edge of the flat
  for (const { i, wx0 } of cellsAround(ctx, 600, 300)) {
    const r = worldRng(ctx, 93, i);
    if (r() > 0.5) continue;
    const d = 330 * Math.pow(6, r() * r()), wx = wx0 + r() * 600;
    const rx = 80 + 220 * r(), ry = 3 + 7 * r(), rz = 50 + 140 * r();
    const dune = mix3([0.7, 0.6, 0.45], [0.74, 0.7, 0.6], r());
    out.gmin = LVL + 0.3;                      // a dune is ground, and has an image
    yield* dome(ctx, out, wx - ctx.x0, d, rx, ry, rz, r, dune, Math.max(20, Math.round(160 * Math.sqrt(out.density))));
    out.gmin = Infinity;
  }
  // the highway: a pale line with its own pole line, at a world-fixed distance that wanders
  {
    const step = 22 / Math.min(1, Math.sqrt(out.density));
    const hd = (wx) => 1250 + 380 * Math.sin(wx / 9000 + wsd % 7) + 120 * noise1(wx / 1500, wsd + 77);
    for (let x = step / 2; x < ctx.length; x += step) {
      const d = hd(ctx.x0 + x);
      const y = groundY(ctx, x, d);
      out(x, y + lift(d) * 0.2, -d, step * 0.7, 0.01, 4, 0.48, 0.47, 0.45, 1, 0, 0, 0, 1, KIND.GROUND);
    }
    const P = 70;
    for (const { i, x } of cellsAround(ctx, P, 0)) {
      const wx = i * P, d = hd(wx) + 14;
      // a pole and its cross-arm as struts, thick enough to stay a line at well over a kilometre
      const y0 = groundY(ctx, x, d), pr = 0.0006 * d, po = withMove(out, chorus(i & 7));   // a chorus along the road
      strut(po, x, y0, -d, x, y0 + 10, -d, pr, [0.34, 0.28, 0.22], 2, 1, KIND.OTHER);
      strut(po, x, y0 + 9.4, -(d - 1.6), x, y0 + 9.4, -(d + 1.6), pr * 0.8, [0.32, 0.26, 0.2], 1, 1, KIND.OTHER);
    }
  }
  // scrub speckle on the flat: dark specks that give the mid ground texture
  out.limit = N * 0.86;
  const rng = ctx.rng;
  for (let k = 0; k < N * 0.06; k++) {
    const d = 320 + 2400 * Math.pow(rng(), 1.8), x = rng() * ctx.length;
    const cl = noise2((ctx.x0 + x) / 400, d / 400, wsd + 66);
    const cw = country(wsd, ctx.x0 + x, d), wSt = cw[1], wWh = cw[3];
    if (rng() > (0.2 + 1.3 * cl * cl) * (1 - 0.96 * wWh) + 0.6 * wSt) continue;
    if (waterAmount(wsd, ctx.x0 + x, d) > 0.3) continue;
    const s = 0.003 * d * (0.6 + 0.8 * rng());
    const c = mul3(flatColor(ctx, ctx.x0 + x, d, rng, { noCells: true }), 0.62 + 0.15 * rng());
    // distant bushes, so a chorus: a third of them lift on each beat, a shimmer across the flat
    out(x, groundY(ctx, x, d) + lift(d) * 0.3 + s * 0.2, -d, s * 1.6, s * 0.4, s, c[0], c[1], c[2], 1, 0, 0, 0, 1, KIND.HEDGE, chorus(k & 7));
    if (out.due()) yield;
  }
  yield* fillGround(ctx, veilOut(out, 3), { power: 1.3, cover: 3, maxR: 0.03, slope: false, color: (wx, d, rng) => flatColor(ctx, wx, d, rng) });
}

// The monolith of the scale dial, as a slab with sides: kit monolith() is a single card, which
// thins to a sliver at the edge of the frame.
function* slab(ctx, out, x, d, o) {
  const rng = o.rng, w = o.w, h = o.h, t = w * 0.22, col = o.color;
  const s = Math.max(Math.sqrt((w * h) / (o.n || 300)) * 0.8, 0.5);
  const base = groundY(ctx, x, d) - h * 0.05;
  yield* box(withMove(out, MOVE.SOLID), x, base, d + t / 2, 1, 0, w, t, h * 1.05, col, s, KIND.SURREAL, rng, { top: false, colorAt: (f, u, v, c) => mul3(c, 0.92 + 0.2 * (v / h)) });
}

function* far(ctx, emit) {
  ctx = levelled(ctx);
  const out = mirrorOut(makeOut(ctx, emit), ctx);
  const N = ctx.count;
  const dz = dials(ctx);
  const wsd = worldSeed(ctx);
  out.limit = N * 0.85;
  const VIO = [[0.36, 0.34, 0.5], [0.42, 0.38, 0.52], [0.32, 0.31, 0.46], [0.46, 0.4, 0.5], [0.38, 0.36, 0.52]];
  // the range: layered curtains, near ones lower and darker, far ones taller and paler
  const layers = [
    { d: 5400, H: 460, l1: 2200, lenv: 6500, gapLo: 0.42, gapHi: 0.6, salt: 3010, w: 0.2, cols: VIO },
    { d: 7600, H: 820, l1: 3000, lenv: 8000, gapLo: 0.4, gapHi: 0.58, salt: 3020, w: 0.3, cols: VIO.map((c) => mix3(c, [0.5, 0.48, 0.62], 0.2)) },
    { d: 10400, H: 1250, l1: 4200, lenv: 9500, gapLo: 0.4, gapHi: 0.56, salt: 3030, w: 0.28, cols: VIO.map((c) => mix3(c, [0.52, 0.52, 0.68], 0.35)) },
    { d: 13000, H: 1700, l1: 5600, lenv: 11000, gapLo: 0.42, gapHi: 0.58, salt: 3040, w: 0.22, cols: VIO.map((c) => mix3(c, [0.56, 0.58, 0.74], 0.5)) },
  ];
  // (where the wild country's water is in reach, the sky's image first, and each layer of the
  // range a second time as its image, coarser: both out of what the range had to itself)
  if (out.wild) yield* skyMirror(ctx, out.raw);
  for (const L of layers) {
    // the further layers are drawn with their own budget share, scaled by this chunk's length share
    if (!out.wild) { yield* rangeWall(ctx, out, { ...L, n: Math.max(60, N * 0.6 * L.w) }); continue; }
    out.mir = false;
    yield* rangeWall(ctx, out, { ...L, n: Math.max(60, N * 0.4 * L.w) });
    out.mir = true;
    yield* rangeWall(ctx, out.img, { ...L, n: Math.max(40, N * 0.2 * L.w) });
  }
  // big mesas: flat tops, strata, long gaps between groups
  for (const { i, wx0 } of cellsAround(ctx, 4800, 1800)) {
    const r = worldRng(ctx, 111, i);
    const present = r(), cx = r(), cd = r();
    if (present > 0.12 + 0.7 * smooth(0.3, 0.62, noise1(wx0 / 14000, wsd + 112))) continue;
    const d = 3600 + 4800 * cd, wx = wx0 + cx * 4800;
    const w = 900 + 2400 * r(), h = 240 + 460 * r();
    const tintAmt = 0.4;
    if (dz.topology > 0 && r() < dz.topology * 0.5) {
      yield* mesa(ctx, out, wx - ctx.x0, d, { w: w * 0.6, h: h * 0.8, rng: r, seed: Math.floor(r() * 1e6), float: true, lift: 500 + 900 * r() * dz.topology, kind: KIND.SURREAL, maxN: 1100 * out.density, tint: [0.46, 0.42, 0.6], tintAmt: tintAmt * 0.65 });
    } else {
      yield* mesa(ctx, out, wx - ctx.x0, d, { w, h, rng: r, seed: Math.floor(r() * 1e6), maxN: 1100 * out.density, tint: [0.46, 0.42, 0.6], tintAmt });
    }
    const nb = Math.floor(r() * 3);
    for (let b = 0; b < nb; b++) yield* mesa(ctx, out, wx + (r() - 0.5) * 3000 - ctx.x0, d * (0.9 + 0.2 * r()), { w: 160 + 360 * r(), h: h * (0.5 + 0.5 * r()), rng: r, seed: Math.floor(r() * 1e6), skirt: 0.35, maxN: 400 * out.density, tint: [0.46, 0.42, 0.6], tintAmt });
  }
  // a wind farm on the far flat
  yield* windTurbines(ctx, out);
  if (dz.scale > 0) {
    // a monolith on the skyline and a mesa of impossible height
    for (const { i, wx0 } of cellsAround(ctx, 11000, 500)) {
      const r = worldRng(ctx, 121, i);
      if (r() > 0.7 * dz.scale) continue;
      yield* slab(ctx, out, wx0 + 1500 + r() * 8000 - ctx.x0, 4200 + r() * 3500, { w: 160 + 80 * r(), h: 1100 + 1400 * r() * dz.scale, color: [0.3, 0.22, 0.24], rng: r, n: Math.round(420 * Math.sqrt(out.density)) });
    }
    for (const { i, wx0 } of cellsAround(ctx, 16000, 2500)) {
      const r = worldRng(ctx, 123, i);
      if (r() > 0.5 * dz.scale) continue;
      yield* mesa(ctx, out, wx0 + 2000 + r() * 12000 - ctx.x0, 6000 + 4000 * r(), { w: 1400 + 900 * r(), h: 1700 + 1800 * dz.scale * r(), rng: r, seed: Math.floor(r() * 1e6), kind: KIND.SURREAL, maxN: 1300 * out.density, skirt: 0.2, tint: [0.46, 0.42, 0.6], tintAmt: 0.4, move: MOVE.SOLID });
    }
  }
  // the ground out here: the pale flat and, past 5 km, the foothills the terrain raises
  // (the foothills and the range's own ground have an image too: fewer, larger discs pay for it)
  let imaged = 0;
  if (out.wild) {
    // (how much of the fill will be drawn twice: the fill's own spread of distances, sampled)
    out.gmin = LVL + 30;
    const sr = worldRng(ctx, 131, ctx.index);
    for (let i = 0; i < 96; i++) if (ctx.terrain.height(ctx.x0 + sr() * ctx.length, ctx.zNear * Math.pow(ctx.zFar / ctx.zNear, (i + sr()) / 96)) > out.gmin) imaged++;
  }
  yield* fillGround(ctx, veilOut(out, 2.6), {
    n: out.wild ? Math.round(out.left() / (1 + imaged / 96)) : undefined,
    power: 1.0, cover: 2.6, maxR: 0.03, slope: false,
    color: (wx, d, rng, x, y) => {
      let c = flatColor(ctx, wx, d, rng, { noCells: true });
      if (y > 20) {
        // foothills: strata by height, blue-violet
        const bi = Math.floor(y / 45);
        const base = VIO[((bi % VIO.length) + VIO.length) % VIO.length];
        c = mix3(c, mul3(base, 0.9 + 0.2 * (hashInts(wsd, 3, bi) / 4294967296)), smooth(20, 90, y));
      }
      return c;
    },
  });
}

export const saltflatBiome = {
  name: 'saltflat',
  palette: PAL,
  // Nearly flat everywhere: the mid and far bands read only through objects that rise (mesas,
  // buttes, dunes, poles) and the range; the terrain's own relief starts far away.
  terrain: { cutting: 0.8, roll: 1.2, rollScale: 900, rise: 0.004, hills: 30, hillScale: 4000, mountains: 1400, mountainScale: 9000, mountainStart: 5000 },
  hazeDist: 10500,
  // On the beat the things on the flat answer, not the land, and they answer in turns: nothing is
  // left to beatKinds (an empty list, so no untagged splat swells in unison). Big things are
  // groves (kit grove(), a pair of groups per kind, neighbours alternating: see gPair()): the scrub
  // (both pairs, by colour), cacti and the boulders of their islands, buildings, the salt hotel,
  // towers, pylons, wind turbine towers, the old telegraph line's poles, the wagons and engines of
  // the dead train, cairns, signs and sleeper stacks, tufa towers. Small things in rows and
  // scatters are a chorus (kit chorus()): the harvested salt cones and the works' piles, stones,
  // tumbleweeds, timing poles, airstrip markers, the highway's poles and the far scrub speckle.
  // People and animals are MOVE.FLASH (they brighten without swelling); vehicles and machines are
  // MOVE.STILL; flags MOVE.FLAG; steam, dust devils and salt dust MOVE.VAPOUR. The mesas, buttes,
  // ranges, dunes and the trackside pole line stay still; the floating mesas, the needle, the
  // monolith and the mesa of impossible height are MOVE.SOLID (spared the dreamlike scatter).
  beatKinds: [],
  // a desert's beat is stronger: what answers is small against so much flat
  beatGain: 1.5,
  // the ground the shows stand on: the terrain, levelled under the wild country's water
  ground: (wx, d, terrain) => levelTerrain(terrain, worldSeed({ terrain })).height(wx, d),
  generators: { trackside, near, mid, far },
};


// layout(seed, x0, x1): where each kind of thing stands between world x0 and x1, as { kind, wx, d }.
// `seed` is the numeric world seed or a string (hashed as the previews do).
function layout(seed, x0, x1) {
  if (typeof seed === 'string') seed = hashString(seed);
  const ctx = { terrain: makeTerrain(seed, saltflatBiome.terrain), seed };
  const W = world(ctx), ws = W.ws, list = [];
  const add = (kind, wx, d) => { if (wx >= x0 && wx < x1) list.push({ kind, wx: Math.round(wx), d: Math.round(d * 10) / 10 }); };
  for (let i = Math.floor(x0 / PC) - 1; i <= Math.floor(x1 / PC) + 1; i++) for (const p of nearPlacesIn(W, i)) add(p.kind, p.x, p.d);
  for (let i = Math.floor(x0 / MC) - 1; i <= Math.floor(x1 / MC) + 1; i++) for (const p of midPlacesIn(W, i)) add(p.kind + ' (mid)', p.x, p.d);
  const pl = pylonLine(ws);
  for (let k = Math.floor(x0 / PYL); k <= x1 / PYL; k++) if (pylonAt(ws, k)) add('pylon', k * PYL, pl.d);
  const wf = windFarm(ws);
  for (let k = Math.floor(x0 / TURB); k <= x1 / TURB; k++) if (turbineAt(ws, k)) { const h = hashInts(ws, 1504, k) / 4294967296; add('turbine', k * TURB + (h - 0.5) * 60, wf.d + (h - 0.5) * 300); }
  for (let i = Math.floor(x0 / 1609); i <= x1 / 1609; i++) add('mileMarker', i * 1609 + 805, 8.2);
  for (let i = Math.floor(x0 / 90); i <= x1 / 90; i++) {
    const r = worldRng(ctx, 21, i);
    if (r() < 0.2) { const wx = i * 90 + r() * 90; add('sleeperStack', wx, 9 + 7 * r()); } else if (r() < 0.06) { const wx = i * 90 + r() * 90; add('rustSign', wx, 8.5 + 2 * r()); }
  }
  for (let i = Math.floor(x0 / 8); i <= x1 / 8; i++) {
    const wx0 = i * 8, dens = smooth(0.35, 0.75, noise1(wx0 / 320, ws + 43)), r = worldRng(ctx, 17, i);
    if (r() > 0.1 + 0.6 * dens) continue;
    const d = 8 + 22 * Math.pow(r(), 1.4), wx = wx0 + r() * 8;
    if (r() < 0.12) add('tumbleweed', wx, d);
  }
  for (let i = Math.floor(x0 / 70); i <= x1 / 70; i++) {
    const r = worldRng(ctx, 33, i);
    if (r() > 0.28) continue;
    const d = 35 * Math.pow(8.5, r()); add('smallRock', i * 70 + r() * 70, d);
  }
  for (let i = Math.floor(x0 / RCELL) - 1; i <= x1 / RCELL; i++) { const rd = roadInWs(ws, i); if (rd) add('road' + (rd.fence || rd.fence2 ? '+fence' : ''), rd.sx, rd.d0); }
  for (let i = Math.floor(x0 / 1100); i <= x1 / 1100; i++) {
    const r = worldRng(ctx, 91, i), present = r(), cx = r(), cd = r();
    if (present > 0.12 + 0.75 * smooth(0.3, 0.6, noise1((i * 1100) / 5200, ws + 95))) continue;
    add('mesa (mid)', i * 1100 + cx * 1100, 380 * Math.pow(7.2, cd));
  }
  for (let i = Math.floor(x0 / 4800); i <= x1 / 4800; i++) {
    const r = worldRng(ctx, 111, i), present = r(), cx = r(), cd = r();
    if (present > 0.12 + 0.7 * smooth(0.3, 0.62, noise1((i * 4800) / 14000, ws + 112))) continue;
    add('mesa (far)', i * 4800 + cx * 4800, 3600 + 4800 * cd);
  }
  for (let i = Math.floor(x0 / 600); i <= x1 / 600; i++) { const r = worldRng(ctx, 93, i); if (r() > 0.5) continue; const d = 330 * Math.pow(6, r() * r()); add('dune', i * 600 + r() * 600, d); }
  for (let i = Math.floor(x0 / 520); i <= x1 / 520; i++) add('logicTower (level 1)', i * 520 + 260, 78);
  return list.sort((a, b) => a.wx - b.wx);
}

export const _debug = { layout, world, nearPlacesIn, midPlacesIn, themeAt };
