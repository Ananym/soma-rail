// Biomes: each one supplies a palette, terrain shape and one splat generator per depth band.
//
// A biome is { name, palette, terrain, hazeDist, hours?, generators: { trackside, near, mid, far } }
//   terrain   overrides for DEFAULT_TERRAIN in terrain.js
//   hazeDist  metres at which haze reaches 63% (the far band needs height and contrast to survive it)
//   hours     optional [from, to] time of day the biome prefers
//   holdHours optional: true keeps the clock inside `hours` for as long as the biome lasts
//   shares    optional { trackside, near, mid, far } summing to 1: this biome's split of the splat
//             budget between the bands (default 0.18, 0.40, 0.27, 0.15)
//   beatKinds optional list of kit.js KINDs that swell and brighten on the beat. Without it,
//             everything above eye level does, which suits flat country but not a biome whose
//             high ground is the scenery (towers, dunes): there, name the things that should
//             answer the music (trees, buildings, tents, boats). MOVE.BEAT tags single splats.
//   beatGain  optional (default 1): scales every beat pulse in this biome (the deserts take 1.5)
//   bigGain   optional (default 1): scales only the big pulse, the kick, which moves the big things
//             (groves, picked and raised things): less than 1 where so much answers it that the
//             whole frame heaves (Tuscany takes 0.7). Lights, chorus groups and people are untouched.
//   lightsOnKick  optional: true puts the lights on the kick (the big pulse) instead of the hats
//   midHue    optional 0..1: the mid band (vocals, melody) turns the lights' hue (the night city)
//   backdrop  optional: one great far thing that stays with the journey instead of scrolling past
//             (Japan's single Fuji). { share, x0, length, zNear, zFar, pivot, generate(ctx, emit),
//             pose(travelled, seed, tanHalfHfov) -> { x, yaw } }: generated once per world like a
//             chunk; each frame it stands x metres right of straight ahead, turned by yaw about a
//             vertical axis pivot metres out. Its share comes out of the same budget as `shares`.
//   gold      optional 0..1: how much of the warm dawn and dusk grade this biome takes (default 1;
//             snow country takes less, or its snow turns the colour of sand)
//   horizon   optional 0..0.6: lowers the horizon in the frame to give the sky more room
//   sky       optional sky hint { stars, deep, milkyWay, clear, constellations, overcast }: brighter stars, a second field
//             of faint ones, the Milky Way, fewer clouds (see sky.js update); starsOnKick: 1 has every
//             star answer the kick together instead of a third of them on each beat; aurora: 0..1
//             hangs curtains of light on a dark night (the fjord)
//
// A generator is a JS generator function:   function* (ctx, emit)
//   emit(x, y, z, sx, sy, sz, r, g, b, opacity, qx, qy, qz, qw, kind)
//     x        metres along the track, relative to the chunk start (0 .. ctx.length); world x = ctx.x0 + x
//     y        metres above rail level (the camera sits at CAMERA_HEIGHT = 2.6)
//     z        negative distance from the track (-ctx.zNear .. -ctx.zFar)
//     sx,sy,sz splat radii (one standard deviation) in metres, before rotation
//     r,g,b    0..1; natural surfaces keep every channel <= 0.8, a channel >= 0.97 marks a light
//              source that ignores the time-of-day tint; opacity 0..1
//     quaternion optional (defaults to no rotation)
//     kind     optional tag from kit.js KIND (mast, wire, tree, ...); the engine ignores it,
//              scripts/check-biomes.mjs uses it
//     move     optional 16th argument, a motion class from kit.js MOVE (flag, traffic lane,
//              vapour, spin, fly, fall): the shader moves the splat. Left out, the splat stays
//              still. Birds on the wing go through kit flightCell(), flyBody() and flyWing()
//   It must `yield` at least every ~500 splats so the engine can spread the work over frames, and
//   emit within about 10% of ctx.count splats.
//
// ctx = { rng, x0, length, zNear, zFar, count, index, layer, terrain, palette, dials, level, beatMetres, seed, hour }
//   rng is per chunk (seed, layer, index); anything that must line up across chunk borders has to be
//   placed from world x with world hashes instead (kit.js worldRng / cellsAround).
//   terrain.height(worldX, dist) gives ground height; use ctx.x0 + x for worldX.
//   dials = { scale, topology, matter, time, logic }, each 0..1 (all 0 at level 0).
//   beatMetres: overhead-line masts stand every beatMetres of world x.
//   seed is the world seed and hour the time of day (0..24) when the chunk was built.
// palette.ground (or palette.underlay), an [r, g, b], also colours the backdrop the engine draws
// below the horizon behind the splats.
// kit.js holds the shared props (ground fill, trees, hedges, buildings, masts, wires, fences, ...).
//
// Craft rules, each learned from something that looked wrong on a real GPU:
// - The scene is only ever seen from a train moving along +x, looking sideways (towards -z), and
//   mostly in motion. Judge a prop over a whole pass (from 60 m before it to 60 m after), not in one
//   still: a building turned away from the line needs its back wall and back roof slope, and every
//   face that comes into view needs splats.
// - Thin straight things (poles, cords, lattice steel, gantries, lamp columns, rails) are kit
//   strut()s sized from distance, never stacked round blobs and never a translucent panel standing
//   in for fine detail. Both turn to fuzz.
// - No large flat or featureless shapes floating in view. A dreamlike variation alters objects the
//   viewer can already name (taller, repeated, floating, misplaced); a new slab of colour reads as a
//   rendering fault. Every element should be nameable from a single still.
// - Anything that crosses a chunk or band border is placed from world hashes (worldRng,
//   cellsAround) and drawn piecewise by every band it passes through; ctx.rng is per chunk.
// - Things meant to be looked at stand 40 to 400 m out. Closer than about 30 m the motion blur
//   eats them; keep the trackside band to ground, fences, masts and blur-friendly shapes.
// - At night the land is tinted to about a fifth of its colour, so unlit things go nearly black.
//   Whatever must be seen at night is a light (a channel >= 0.97, KIND.LIGHT) or stands lit beside
//   one, with the lit surface painted bright by hand. See nightcity.js.
// - Generators run on the main thread in slices. Stay near 2 to 3 microseconds a splat
//   (scripts/check-biomes.mjs prints it): no per-splat searches, cache per-chunk layout once.
// - Look at every new prop with scripts/pass-strip.mjs: it shows the thing at five angles across a
//   pass. What is drawn only for a face-on view (one-sided sheets, half cylinders, rows of beads,
//   splats spaced wider than they are big) turns into a cloud of loose splats at the sides of the
//   frame. Neighbouring splats of one surface should overlap: centres no further apart than about
//   one and a half radii, at every budget.
import { placeholderBiome } from './placeholder.js';
import { downsBiome } from './downs.js';
import { saltflatBiome } from './saltflat.js';
import { nightcityBiome } from './nightcity.js';
import { pinewoodBiome } from './pinewood.js';
import { karstBiome } from './karst.js';
import { dunesBiome } from './dunes.js';
import { himalayaBiome } from './himalaya.js';
import { motorwayBiome } from './motorway.js';
import { winterBiome } from './winter.js';
import { fujiBiome } from './fuji.js';
import { tropicsBiome } from './tropics.js';
import { alpsBiome } from './alps.js';
import { monsoonBiome } from './monsoon.js';
import { tuscanyBiome } from './tuscany.js';
import { autumnBiome } from './autumn.js';
import { atlanticBiome } from './atlantic.js';
import { estuaryBiome } from './estuary.js';
import { bayouBiome } from './bayou.js';
import { DRAFTS } from './drafts.js';

export const BIOMES = {
  downs: downsBiome,
  pinewood: pinewoodBiome,
  saltflat: saltflatBiome,
  nightcity: nightcityBiome,
  karst: karstBiome,
  dunes: dunesBiome,
  himalaya: himalayaBiome,
  motorway: motorwayBiome,
  winter: winterBiome,
  fuji: fujiBiome,
  tropics: tropicsBiome,
  alps: alpsBiome,
  monsoon: monsoonBiome,
  tuscany: tuscanyBiome,
  autumn: autumnBiome,
  atlantic: atlanticBiome,
  estuary: estuaryBiome,
  bayou: bayouBiome,
  placeholder: placeholderBiome,
};

// Unfinished sceneries (drafts.js) exist only when asked for: ?drafts=1 in the page's address, or
// DRAFTS=1 in a Node script's environment. Without that nothing can reach them, by name or by chance.
export const draftsWanted = (() => {
  if (typeof location !== 'undefined' && location.search) return new URLSearchParams(location.search).get('drafts') === '1';
  return typeof process !== 'undefined' && !!process.env && process.env.DRAFTS === '1';
})();
if (draftsWanted) Object.assign(BIOMES, DRAFTS);

export const DEFAULT_BIOME = 'downs';

export function getBiome(name) { return BIOMES[name] || BIOMES[DEFAULT_BIOME]; }
