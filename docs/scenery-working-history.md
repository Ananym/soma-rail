# Scenery: how it has been made and looked at so far

A record for agents picking up scenery work on Soma Rail. It says what was done, what went wrong and
what the cause turned out to be, up to 29 November 2026. It is history, not a rulebook: each entry was
true of the code and the machine at the time, and the reason is given so that a later reader can tell
whether it still holds. The standing rules live elsewhere: `CLAUDE.md`, the craft rules at the top of
`soma-rail-app/src/window/biomes/index.js`, and the `MOVE` comment in `biomes/kit.js`.

Commands below were run from `soma-rail-app/`.

## What "an asset" has meant here

Every piece of scenery is code. A biome file (`src/window/biomes/<name>.js`) has four generators, one
per distance band (trackside 2.5 to 30 m, near 30 to 300 m, mid 300 m to 3 km, far 3 to 14 km), and
each emits Gaussian splats for a chunk of world: position, three scales, colour, opacity, rotation, a
kind and a motion class. Nothing was modelled, scanned or downloaded for the fifteen biomes (photo
splats are a separate matter, covered in `docs/procedural-train-window.md`).

The camera is 2.6 m above the rail looking sideways. On a 1080p screen something h metres tall at d
metres is about 1158 × h / d pixels. That one number settled most arguments about size.

## The loop that was used

Work settled into four stages, each slower and more trustworthy than the one before.

1. **CPU preview, seconds.** `node scripts/biome-preview.mjs out.png "biome=autumn&seed=11&hour=12&jump=4000&kmh=0&budget=600000" 1600x900`
   took 2 to 4 s. Nearly all iteration happened here: render, open the PNG, enlarge a crop, change the
   code, render again. For autumn at noon the engine's own tint and haze were passed in
   (`tint=1,0.985,0.966&haze=0.73,0.738,0.737`) so the preview's colours matched.
2. **Engine still, minutes.** `node scripts/window-shot.cjs out.png "<same query>" --size 1600x900` ran
   the real engine in headless Chromium's software renderer: 10 to 20 minutes at the default 600k
   splats, depending on what else the machine was doing. `scripts/pin-shots.cjs` (several pinned variations of one view) took
   about 8 minutes at 960×540 and 300k. These were used to confirm what the preview showed, two or
   three times a round, never to iterate.
3. **Tests.** `node scripts/check-biomes.mjs` (2060 runs; it also prints microseconds per splat per
   band), `node scripts/check-audio.mjs`, `npx vite build`, then `ONLY=tuned` and `ONLY=touch` with
   `node scripts/app-check.cjs`.
4. **Ship.** Commit, push the working branch, push `main` (which deploys), then poll the live site until
   the bundle's file name changed and grep the deployed chunk for a constant from the new code.

Views were named by seed and `jump` (metres travelled). The same handful were used all through a
round (for autumn: seed 11 jump 4000, a long reach; seed 7 jump 7500, a middle reach with an island;
seed 7 jump 300, a narrows), so before and after could be laid side by side.

## How the work was divided

Through November 2026 most scenery was written and reworked by subagents, one per biome file, each
in its own git worktree under `.claude/worktrees/`. The arrangement that held:

- A subagent edited one file and nothing else, did not commit, and handed back a path. The main
  session copied the file into the main checkout, committed, tested and pushed. Whole files were
  copied, which is why nobody else could touch them meanwhile.
- Every subagent got a common brief (how the view works, the pixel formula, the tools, the hard
  rules) and its own brief. The owner's feedback went into the brief word for word, in quotes, then
  what the main session could see in stills, then what "done" would look like and how it would be
  checked. Suspected causes were given as suspects to confirm or rule out.
- Hand-backs were asked for in a fixed shape: the changed file, what was found and done per job,
  before and after stills with enlarged crops, figures, the last line of `check-biomes`, and
  everything that could not be verified.
- A subagent that had already done a round on a file was resumed with the next brief rather than
  replaced, so it kept what it knew about the file.

The briefs and all the evidence images lived in a session scratch folder and are gone. The common
brief's content is folded into this document.

What went wrong with it:

- **A hand-back's stills were not all of the file handed back.** In autumn round four, three engine
  stills were listed; two predated the last edits and the report said so only in its final lines. The
  one still of the final file showed three defects the report had not mentioned (a comb-toothed
  mountain skyline, two white slabs on the far shore, a wire-straight pale line at the water). After
  that, the first act on any hand-back was to render the handed-back file oneself and enlarge it.
- **Acceptance was passed on a figure nobody had looked at.** "No beat blurs the forest" was reported
  from changed-pixel percentages. The stills, when opened, showed the swelling colour running together.
- **A round took four hours.** The fixes to its hand-back were then made directly in the main session
  in about two, because each was local and the preview loop was seconds. Sending it back would have
  cost another round trip for a dozen local changes.

## Finding out what a patch of the picture is

The most useful technique of the autumn work, and the one that came latest. Guesses at a pale patch
from reading the code were wrong more than once; colouring it settled it every time.

- **A coloured copy.** The biome file was copied beside itself, one pass's splats given a loud colour
  in the copy (far band magenta, rock lumps green, open ground blue, forest floor cyan), and the copy
  drawn with `proto=/abs/path/copy.js`. The picture then says which pass drew a patch.
- **A green backdrop.** With `palette.underlay` set to pure green in the copy (and `haze=0,1,0`), a
  hole in the land shows green. This separated "pale rock" from "nothing drawn here" at once.
- **Logging a pass's count against its allowance** from the copy (`console.error` in the pass) showed
  that mid-band chunks were dropping 20 to 46% of their trees, and later that a new pass was taking
  41% of the far band at the phone budget.
- **A probe script** that imported the biome's `_debug` export and printed surface type and height
  along a line found a 9 m step at the far waterline in one run.
- `tags=1` and `beatSeq=0..3` in the preview, and `tags=1` with `beatPin=1&bigPin=1&smallPin=1&beatSeq=N`
  in `pin-shots.cjs`, showed which trees answer which beat.

`proto`, `tags`, `beatSeq` and the underlay were first written into a scratch copy of the preview
script and were added to `scripts/biome-preview.mjs` on 29 November.

## Things that looked wrong, and what they were

Each of these was reported by the owner or seen in a still. The cause is what was found, not what
was first suspected.

**Shape and focus**

- *Round soft blobs where an object should be; hay bales with prongs.* A splat's scale is one standard
  deviation and it shows to about twice that, so one splat the size of the thing has a halo instead
  of an edge. Faces became many small splats lying in the surface; thin things became `strut()`s
  sized from distance.
- *Near trees out of focus (autumn close woods).* About 130 round blobs per tree. Redrawn as sprays of
  small elongated leaf strokes, about 390 splats per near tree.
- *Distant forest "a blurry mass".* Wide lumps and sideways-stretched splats, which read as motion
  blur. Redrawn as one crown per cell of a world grid, the cell sized so a crown stays about 6 px
  across, each crown a shaded body under a lit cap with a dark gap round it.
- *Distant pines as a ball on a stick.* Too few splats left for a tree drawn part by part. A far
  conifer became a narrow dark cone with a lit sliver.
- *People, animals and small buildings too small to read.* Found repeatedly. Life was drawn at 1.5 to
  2.5 times life size, 30 to 150 m out, in the open.

**Holes.** A heightfield has no faces, and a fill that samples by area on the map gives a steep face
almost no samples. What shows through a hole below the horizon is the engine's underlay (haze colour
near the horizon), and above it the sky or the far band. Every one of these looked like a pale smear:

- *White slabs and grey streaks at the foot of the far shore.* The far land's height formula gave 9 m
  at the waterline wherever the shore ran forward of the hills' base line: a wall with no face, the
  trees on top and the backdrop showing under them. The land was made to rise from the water over
  40 m.
- *Bare bands across wooded hillsides.* An occlusion cull tested each tree against the skyline along
  the ray square to the track only. The window looks 40 degrees either side of square, so land behind
  a spur was culled while in plain view from down the line. The cull now needs a point hidden along
  three rays (square, and 36 degrees either side).
- *A thin, holed forest in hilly stretches.* Chunks whose trees overran their share dropped the
  excess at random, up to 46%. They now lay the grid again with larger cells: fewer, bigger crowns
  that still cover the hill.
- *An arch of sky through a mountain.* A cliff with next to no area on the map. See ridgelines below.

**Edges**

- *A mountain skyline like a comb.* Face strokes hung from their sample point by 0.7 of their scale
  while showing to twice it, so each stood up over the crest. Two changes: strokes hang by their
  whole visible half length, and crests are found on the map (where the ground tops out and falls
  away behind), joined column to column, and drawn as a thin splat along the ridge with thicker ones
  hanging under it. The first version of the join made spikes at summits (a steep piece overshooting
  its upper end) and then battlements (unjoined level pieces); sliding steep pieces down their own
  line fixed both.
- *A pale line the whole width of the lake, like a wire.* A uniform waterline. It now comes and goes:
  pale where rock or sand meets the water, dark where forest overhangs.
- *A bare island as a pale ghost dome.* One or two splats the size of the fill's sample, drawn
  upright. Open ground across water became three small low splats per sample.
- *Rock faces like puffs of smoke.* Pale rock lumps on a dark hill. Darkened to weathered granite
  with a dark joint on a third of them. Joints on every lump had read as a printed dash pattern.

**The beat**

- *"Nothing beat-reactive on screen" in a forest.* A wall of one kind of tree swelling in unison
  changed 7 to 11% of pixels, all at the outlines. What reads is contrast between neighbours: each
  kind got a pair of groups that are never lit together, neighbours alternating, and the shader gained
  a hop and a glow on top of the swell (22 to 38% of pixels in close forest).
- *A swelling person or animal looked uncanny.* People and animals brighten on the beat and never
  change size.
- *A distant treeline swelling as one lump was distracting* (pine forest), but distant trees split by
  colour were wanted (autumn lake). Both hold: a mass stays still; separate crowns grouped by colour
  answer.
- *Swollen crowns running together at the peak.* Crowns were narrowed to 0.88 of their cell. It still
  goes soft at a held peak; in motion the peak is brief.

**Birds**

- *Raptors flapping like pigeons, then not at all.* Three wing-beat kinds came of it: a quick burst,
  a steady beat, and a soar with two slow beats every twelve seconds or so.
- *A symmetric slow beat pulled a V-shaped wing into beads.* Seen only on stepped frames. The beat
  was made mostly downward.
- *Geese "really slow".* Birds going the train's way flew at half its speed. At 0.7 they stay in view
  longer, and a bird's splats exist only while its chunk does, so every steady flier had to sit within
  84 m of the track.

**Budget**

- *A pass with a fixed cost in a budgeted band.* The ridgeline pass cost by length of ridge: a fifth
  of the far band at 600k splats, two fifths at a phone's 300k, more than all of it at 100k. Nothing
  showed this at the budget everything had been looked at in. Its pieces now lengthen as the
  allowance falls.
- *Forest floor standing over the trees at 300k.* A splat sized up to cover slopes was fine at 600k
  and smothered the crowns at half that.
- *Things placed late silently missing.* Several biomes stop placing props once a share of the count
  is used.

## Measuring

- **Changed pixels.** Share of pixels whose summed absolute RGB difference against the unpinned still
  exceeds 30 (Python with PIL and numpy). Whole-frame figures hid what mattered in a lake view, where
  forest is a fifth of the frame; measuring by strip (far shore and hills, reflection, mountains)
  showed 30 to 61% on the shore and 0.2% on the reflection.
- **Census.** Counting things per kilometre from the biome's layout export, before and after, and
  listing what stands in six named views, answered "the lake is sparse" with numbers (5.5 to 22 per
  kilometre).
- **Seconds in view**, from stepped frames, for anything that moves relative to the train.
- **Microseconds per splat** from `check-biomes`. It moved by up to a third between runs on a busy
  machine, so figures were compared only from quiet runs.

## Motion on a machine that cannot play it

Headless Chromium here draws without a GPU, at a few frames a minute. Motion was looked at as stepped
frames: `node scripts/motion-frames.cjs outDir "<query>" --n 80 --dt 0.234 --travel 6.5 --size 960x540`.
A frame took up to a minute with travel, and two runs of 80 frames outran a two-hour limit.
`scripts/pass-strip.mjs` shows one object at five angles across a pass and was run on every new prop.
A flying bird's position depends only on metres travelled, so a later part of a pass could be filmed
by starting at a later `jump`, and that is how the skein's exit from a wide window was finally seen
(36 frames at 640×270).

## The machine

- Four cores, shared. Two heavy commands at once made both crawl and made `app-check` fail for no
  reason; it was only trusted on a quiet machine.
- Editing any file under `soma-rail-app/` while an engine shot was serving from that checkout reloaded
  the page and ruined the shot. Edits went into a worktree copy until the shot finished. Committing
  during a shot was safe.
- Background jobs were killed at their timeout (a 40-minute job once lost its third still), and
  foreground commands at 10 minutes.
- Frame rate was never judged here.

## What no agent has seen

A real GPU, continuous motion, live radio driving the beat, and an upright (phone portrait) window.
Everything above was judged from software-rendered stills and stepped frames. The owner's eyes on a
real GPU found, each round, things no still had shown.

## 29 November 2026: the wide beat pass, three new biomes, two rebuilds

One session on the owner's Windows machine, which changed two things about how the work was done.

**A real GPU was available.** `npx vite --port 5199` and the Claude in Chrome extension opened
`window-harness.html` on the owner's own browser: 144 frames a second at 600k splats, a second or two
to load a view. Everything listed above under "What no agent has seen" except live radio and a phone
could now be looked at: motion, hop and glow, chorus, chase, the shader's own colours. Useful URLs:
`?biome=x&seed=7&jump=N&hour=H&frame=0`, with `kmh=0&rate=0.0001` for a near-still (the motion clock
only runs while the train does, so `rate=0` freezes the traffic and the flight too),
`beatPin=1&beatSeq=N` for a held beat, `midPin=` for the mid band, `fire=<show>[:style]` and `eventT=`
for events. `window.harness.params.fire = '...'` from the console starts another show without a
reload. Playwright is not installed on this machine, so `window-shot.cjs` and friends do not run here.

**Subagents shared one checkout without worktrees.** Fourteen at once, one biome file each. Each
worked on `biomes/_wip_<name>.js` (same directory, so relative imports resolve), previewed it with
`proto=file:///C:/...`, and copied it over the real file only when finished. A half-edited real file
would have broken every other agent's preview, since `index.js` imports them all. New biomes were
registered by the main session after hand-back; `check-biomes` then found things the agents' own
harnesses had not (a 200 m band margin where the check allows 150; 1,383 splats between yields).

What the GPU showed that the CPU preview had not, each within minutes of a hand-back:

- *Lorry boxes glowing like screens at night.* A pale colour under the vehicles' lamp-lit factor.
- *A mid-band hue turn that took the night city lime green.* Warm windows turned +50 to +100 degrees
  go through yellow to green; turned the other way they go through rose to magenta. The sign of the
  angle was the whole fix.
- *Lamp-post banners as soft coloured blobs* at 30 to 60 m. Removed.
- *A sandstorm nobody could see.* Haze the colour of the sand it crosses, drawn in to 200 m, changes
  nothing. It needed air darker than the ground, a veil that hides the sky, and paler sand streaming
  in front.
- *Fireflies as dim dashes.* A point light near the line is smeared by the train's speed. They got
  the SHARP bit (SOLID, spared most of the blur) and four times the number.
- *Near water flat black over half the frame* (bayou by day), and *moss that read as dry grass
  standing on the ground* under the live oaks: pale strands with pale lawn behind them and no visible
  limb above. Moss needs dark behind it and a limb to hang from.
- *Karst towers as out-of-focus foam.* Thirty thousand square metres of rock face at 130 m on ten
  thousand splats. Elongating the splats down the fall line (sharp across, long down) bought the
  fluting; it is still the softest thing in the app.

Rules that came out of it:

- Lights cannot hop (grove excludes them), so a building on a grove jumps off its own lit windows.
  Buildings with lit windows took chorus groups instead (winter, monsoon), or kept still with their
  lights on the kick (night city).
- "Everything should beat" in bare country was answered by adding things that belong there in number
  (salt cones, cairns, dune scrub, junipers, fireweed), not by making the land move.
- Groups 0 and 3 of a grove light on the same beats in a run of four; a pair two apart (0/2 or 1/3)
  always has exactly one member lit, which is why kinds are dealt pairs.

## 12 December 2026: a round of owner's notes across ten biomes

One session on the owner's Windows machine. Six Opus subagents, one biome file each (fuji, tropics,
atlantic, estuary, bayou, karst), on `_wip_<name>.js` copies in the shared checkout as in November;
the main session took the shader, the kit's notes and the small jobs (pinewood, tuscany, the photo
pieces). `scripts/check-biomes.mjs` gained `PROTO=file:///...copy.js` (check a working copy) and
`ONLY=name`, so an agent could run the checks on its own copy. Each hand-back was looked at on the
GPU (`npx vite --port 5198`, the harness in the owner's Chrome) within a minute or two of arriving.
A second session was adding draft biomes in the same checkout at the same time; the two agreed by
message which shared files each was in.

What each thing turned out to be:

- *Birds "so slow that they are practically hovering".* Birds going the train's way flew at up to
  0.84 of its speed (FAST), the geese at 0.7: they hung in the window. The November note above
  ("Geese really slow ... at 0.7 they stay in view longer") had answered the same complaint by
  going the wrong way. A bird's speed over the ground is now its kind's and the same either way:
  0.33 to 0.43 of the train's in bursts, 0.3 to 0.4 soaring, 0.5 to 0.56 steady, 0.55 to 0.63
  fast. The 84 m and 50 m limits are gone. The circling vultures of himalaya and saltflat are not
  MOVE.FLY at all: they stand in the sky over one place, and were left.
- *Motorway vehicles "weirdly blurry" by night.* They were rigid already; a car was four splats
  0.86 m long, 1.2 m apart, and took the land's whole motion blur though it runs beside the train.
  The shader now draws the markers either side of a vehicle in to it (a car's in two staggered
  rows at a quarter of the spacing, a lorry's at half), and smears a vehicle by its own speed past
  the window.
- *Japan: crowns without trunks.* The front rank of a wood's crown grid drew, for every broadleaf
  kind, only a near-black splat under the canopy, and a trunk only inside 105 m, dark on dark.
  Trunks are sized from distance now (r = max(0.2, 0.0011 d): as wide as its own smear at any
  range) in a bark lighter than the shade behind.
- *Japan: "islands?" as stacked slabs with streaks.* facetRock blocks 10 to 30 m across on 380
  splats, seen beyond 100 m, and a foam ring of ten splats each long along x. Not the blur: the
  stills were the same at kmh=0.
- *Tropics: a beached canoe as a red smear.* One ellipsoid of radius L/2 for the hull. Again the
  same at kmh=0. And canoes stood 9 to 28 m out in the trackside band; they stand from 36 m now.
- *Karst: "left/right edge effects" on the large boats.* Tour boats 18 to 24 m long were drawn by
  a chunk only when their centre lay within 6 m of it: one in seven was cut square at a chunk
  border. And the awning and the wake were each one long splat, lines running out past both ends.
- *Atlantic: buildings with no roofs.* Houses were drawn last in a harbour chunk and the roof last
  in a house, and `out.limit` cut them off: 15 of 45 roofs at 600k, 25 of 45 at 300k ("Things
  placed late silently missing", above, once more). Also ruins with whole walls, which read as
  houses without roofs.
- *Atlantic: gulls with angular wings.* Two straight flyWing pieces in a V. A wing is now six
  overlapping pieces along a bent line, each lifted in proportion to its distance out, so the
  shader's beat bends it instead of folding it.
- *Bayou: moss.* The live oaks still read as dry grass: limbs near-black and unseen, moss down to
  0.7 m above the lawn, moss blue-white. MOVE.SWAY serves for a hanging strand if each piece
  carries its depth below the limb in place of its height above a root.
- *Estuary: "more industrially dense", "actual shape pulses".* Works stood before a third of the
  line and nothing industrial stood nearer than 300 m. A flame, a plume or a row of vents changes
  shape on the beat when its parts are dealt chorus groups in an order that makes the lit run
  step along it. A puff train hidden inside its VAPOUR body changed 1 to 3% of pixels; standing
  clear of it, 4 to 8%.
- *Tuscany: "the full beat is a bit overwhelming".* A new biome field, `bigGain` (0.7 there),
  scales the kick's pulse alone.
- *Farmland: photo pieces "clash massively".* Switched off (`KIT_RULES.downs` is empty, `kit`
  defaults to 0); the mechanism and the files remain.

Three of the faults (canoe, islets, tour boat ends) were one splat the size of the thing, the
first entry under "Shape and focus" above; and in each the owner took it for blur. Rendering at
`kmh=0` beside `kmh=100` told the two apart at once.

Not seen in motion by anyone when this was written: the moss's sway, the dolphins' MOVE.RIDE, the
gulls' slow beat, the swell crests' march, the estuary's effects on real music.

## 12 December 2026: shows in two tiers (highlights and ambients)

The owner asked for more events throughout: highlights at the song's high points, "especially
dynamically responsive to the music", and ambient events that "serve to make the scene feel more
real and alive, generally not too intrusive"; every scenery, the drafts included, to have at least
one highlight and a few ambients.

- `events.js` now runs two shows at once, one of each tier. A drop sets off one of a scenery's
  `drop` list (the highlights), a breakdown one of its `calm` list, and the `ambient` list runs on
  its own clock (one 18 to 40 s after the last ended, begun on a beat). `fire=ambient` starts one.
- New shows live one to a file in `src/window/shows/`, each `{ name, make(T, rng, ctx, strength,
  opt) }`: lasers, jets, murmuration, avalanche, breach, contrail, helicopter, satellite, rainbow,
  blimp, rider, caravan, dustdevil, raptors. The older shows in `events.js` were given beat-timed
  moments and live responses, `opt.n` small versions for the ambient tier, and new styles.
- Looking at a show without a browser: `biome-preview.mjs` takes `fire=<show>[:style[:k=v]]` and
  `eventT=`, with `pulse=`, `mid=`, `bpm=`, `chase=` for the music held in the still, and `show=<file
  url>` for a module not yet registered. `scripts/check-shows.mjs` runs every listed show through its
  life in every scenery and hour it is listed for, and counts each scenery's tiers by hour.

What went wrong on the way, and what it was:

- *Mountains with flat terrain.* In himalaya, alps, winter and fjord `terrain.height` is flat; the
  land is the biome's own. Those biomes now have `ground(wx, d, terrain)`, and the runner hands the
  shows that as `ctx.terrain.height` (`ctx.rawTerrain` is the plain one). Sea sceneries have
  `seaAt(wx, terrain)` for the whales.
- *A rider nobody could see.* Shows that pace themselves against the train read its speed when
  made; fired at page load the train is still pulling away, so the rider was placed behind it and
  gone at once. Shows plan by `ctx.pace` (the cruising speed) now.
- *The fjord is held in polar night* (and the estuary at blue hour), so a list of daytime shows
  there is never seen. `check-shows.mjs` fails a scenery with no highlight, or fewer than three
  ambients, at an hour it can be seen at.
- *The CPU preview flatters small things less than a downscaled screenshot does.* A figure 50 px
  tall at 1080p is 20 px in a half-scale browser capture; riders were first taken for missing, then
  for too small, before the real fault (above) was found. They were also drawn 1.5 times larger.

Not seen in motion on real music by anyone when this was written: any of the beat responses (they
were checked in stills with the pulse held at 0 and 1, and on a synthetic beat in the life runs).
Judged only in stills: herd camels (left out of the table), spindrift (faint), the avalanche on
alps (mostly hidden; weight 1).

### Later the same day: shows floating, and riders added where the scenery has its own

The owner saw elephants walking on thin air in the monsoon and a motorbike couple twice the size
of everyone else, also in the air. What it was:

- A show stands things on `ctx.terrain.height`, the shared terrain. Eleven sceneries draw their own
  ground far from it (monsoon 8 to 48 m lower, autumn 20 to 40 m, tuscany 11 to 30 m, atlantic 4 to
  15 m; dunes up to 20 m higher), and only four had the `ground()` hook the runner hands to shows.
  Every scenery with its own height function now has one (monsoon, autumn, fuji, karst, mesa,
  tuscany, bayou, atlantic, tropics, dunes, estuary). A new scenery with its own ground needs it too.
- Riders were drawn 2.3 times life size so that they read; beside the scenery's own life-size
  people that looks wrong. They are now about 1.25 times life size.
- The owner: where a scenery already has riders (monsoon, fuji, tuscany, alps), do not add more as
  a show; make the existing ones livelier. The added riders are out of those lists, and the
  shader's RIDE class (the scenery's own mopeds and cyclists) now rides up to twice as fast as the
  music grows loud (`uRide`, the director's slow loudness) and bumps on each kick.
- Autumn is mostly lake and a show cannot tell water from land, so nothing that walks is listed there.

## 12 December 2026: a polish round by six agents, and variety along the line

The owner: within a song the view often stays in one kind of scene too long. Six Fable agents
(five over the existing sceneries, one building the savannah draft that replaces the red-rock
"mesa") worked from CPU stills only. What is worth keeping from it:

- **What decides a scenery's stretches** is always distance along the line: slow noise or hashed
  cells of world x. Nothing musical. A song covers 5 to 9 km, and many of those noises turned every
  3 to 9 km. They now turn every 1 to 2 km, or are dealt as shuffled hands of the kinds (bayou,
  salt flat, Fuji, savannah) so every kind passes and none follows itself. Slow noise gives runs
  with a long tail (17 km estuary mouths, 13 km of bayou without land); a dealt hand does not.
- New kinds of stretch: orchards and parkland (downs); grazing country and lakes (alps); steppe,
  shallow water and white salt as ground (salt flat); sand in three tones (dunes); deep woods and
  stubble (winter); a river reach and palm gardens (monsoon); districts and river reaches (night
  city); a depot (motorway); wooded slopes and more openings in the wall (fjord).
- Recurring causes of things that looked wrong:
  - Large ground-fill discs hide small things lying on the surface (Fuji's tea rows, the monsoon's
    boats). Put the pattern in the fill's colour, or lift the thing a little.
  - An animal or a crown drawn as one or two splats its own size is a glow, not a thing (atlantic
    cattle and sheep, alps broadleaves, Tuscan olives). A dozen small splats, lit above and dark
    below, read. Kit `broadleaf` on about 100 splats is a soft ball at 60 to 200 m.
  - One light splat a metre across close to the line is a white ball a third of the frame high
    (the night city's platform advert).
  - Where two lakes at different levels overlap, taking the first found leaves a wall with no face
    (pinewood): the higher water must win.
  - Kit `house()` clamps its windows to 0.8, so a village is black at night unless the biome adds
    lights itself (downs now does).
- Not done, known: no reflections on the salt flat's water (needs the engine); the night city's
  river is a thin band because the eye is low; the savannah's burnt stretch is flat and too green;
  `check-biomes.mjs` samples four chunks and mostly noon, so long runs between yields elsewhere
  (port, estuary) escaped it until the layouts moved.
- Git Bash `sed -i` strips CRLF line endings: use a Node script on files that have them.

The same day, outside the sceneries: a change of track now waits about seven seconds to hear the
song and then chooses among the sceneries not seen lately by fit to the channel and to the sound
(director.js `VIBE`, `vibeNow`, `chooseBiome`); the engine draws nothing while the page is hidden.

## 12 December 2026: an asset round by seven agents (definition and movement)

Seven agents, one on kit.js and six on groups of sceneries, each asked to look at the things that
stand in a scenery (animals, vehicles, trees, buildings, water) and redraw whatever read as a soft
lump, and to tag more of it to move. Layouts were to stay as they were. What is worth keeping:

- **A body drawn as one splat its own size is a glow with no edge.** Nearly every animal and vehicle
  that looked wrong was this. The cure each time was a skin of many small flat splats, lit on top,
  dark beneath, with a ground shadow. Kit `broadleaf`, `conifer` and `bush` got the same cure (leaf
  strokes over a dark core); kit `blob` did not, so crowns built from raw `blob` are still soft.
- **Reflections are mirrored geometry under a translucent water veil**, not streaks painted on
  opaque water: streaks stay under their lamp only from straight abeam and slide as the train
  passes. Salt flat, night city, alps lakes and the autumn islets now do it the bayou's way. The
  port basin still has the sliding kind (`mirrorDrip`).
- **The savannah burn** was grey-green sheets. What reads as a burn: black ground mottled per splat
  with ash streaks laid long along the line, green only as separate blades, an edge with tongues
  and unburnt islands, and nothing burnt beyond the fire line.
- **A crash the checks did not catch**: night city indexed a colour table with `(i + t) % n` where
  `i` is a cell index that goes negative. check-biomes passed; it showed only in the browser. Use
  `((x % n) + n) % n` on anything derived from a cell index.
- Kit `house()` now draws a door on any house with windows and takes `lit` for night windows (no
  scenery passes it yet). Its random draws depend on size, so resizing a house reshuffles what
  follows it. Downs, pinewood and motorway draw their houses with `windows: false` and dress them
  themselves.
- Editing kit.js while other agents render breaks their runs for as long as it does not parse, and
  any source edit reloads a motion-frames page mid-run. Patch a copy and install it whole.
- The app's `jump=` does not land on the same view as the preview's; `kmh=2` holds a place still
  enough to look at. The window takes 15 to 20 seconds to appear on this machine.
- Farmland has no ground shows now: its fields are hedged, and a rider or herd goes through the
  hedges. The cyclists' pedals turned backwards for a bike facing forward (the crank angle's sign).

Seen on the GPU: salt flat mirror, night city, savannah plain, monsoon road, farmland. Everything
else was judged from CPU stills by the agent that made it; most new movement tags have not been
seen moving.

## 13 December 2026: a pass over the birds, and the demo reel

The owner: scenery birds "weirdly shaped, like huge bodies in proportion to their wings", and the
hovering birds of prey unrealistic beside the ambient show's soaring ones. Three agents redrew the
birds in fourteen sceneries. What they found is worth more than the list of birds:

- **The still preview drew flying birds thinner than the browser.** The shader gives every flying
  splat a depth equal to its height (`scales.z = scales.y` in sparkPatch.js), so a wing piece is a
  round tube; the preview left that axis as the tiny lift value, a flat ribbon. A wing pointing at
  the eye was a hairline in the preview and a fat stroke on the GPU. `biome-preview.mjs` now does as
  the shader does. Anything judged from it before this date flattered the birds.
- **A splat's size is a sigma, not a half-length.** A body of "0.42 k" shows about 1.7 k long. Most
  bodies were as long as the whole span for that reason alone.
- **A soaring bird flying level along the line shows the train its wings end on**: a stick beside a
  body. In dunes, salt flat and savannah they now head across the line, banked a little, the wing
  plane tilted to the window (the shader still carries them along the line: watch for sliding).
  In alps, pinewood and autumn they face the train, and body pieces must then lie along the body as
  the eye sees it, not as flat ovals across the wings.
- Proportions that read: span 2.2 to 2.8 body lengths, body a ninth to a twelfth of the span wide,
  each wing an arm and a hand ending in a dark tip or splayed fingers, a small head, a visible tail.
- The same `flier()` helper is now copied into atlantic, estuary, port, fuji, bayou and tropics
  (kit.js was off limits to parallel agents). It belongs in kit.js.
- The farmland ambient kites are drawn as red kites (white window in the hand, five black fingers,
  long forked tail, pale head) and fly nearer and lower (`opt.d`, `opt.k` on the raptors show), since
  at the show's usual range a kite was a red speck at the top of the frame.

`?reel=8` is a demo reel for recording: every scenery in listed order for that many seconds, a
highlight show a moment after each appears, and the shortest tunnel the rebuild allows (3 to 4 s
here; the engine gives the rebuild 14 ms a frame inside a reel's tunnel, and does not count those
frames against the resolution). `reel=4` through every scenery is also a quick way to smoke-test
all of them on the GPU for console errors.

app-check's "tuned" case had been failing since the credits panel lost its photo credits (it
wanted eight items; there are three). Its last line is the last case's, not the run's: read the
exit code or every PASS/FAIL line.

The reel's tunnel, later the same day: timed with `debug=1` (it logs each tunnel), the wait turned
out to be the tunnel's own geometry (mouth 28 m ahead, the far portal held 60 m ahead while the
world built, 5 s in all), not the build (0.6 to 1.4 s). The reel now settles its next world the
moment the present one appears (`state.reelNext`) and the engine builds it in the spare part of
each frame's slice (`pre` in engine.js; `startChunk` takes the world to build for), adopting the
finished chunks at the swap. Tunnels are 1.9 s from mouth to clear, under a second of it dark, and
the build takes none of it. Ordinary tunnels are a second shorter too (150 m, was 180).
A browser tab that is not in front does not run the view (the hidden-tab guard), so a long wait
between screenshots stalls a test: take a small zoom every few seconds to keep it alive.

## 13 December 2026: legs, rain that looked still, petals only where cherries are

- Animal legs (herd, caravan, rider): the old legs were single sticks or pendulums swung from the
  hip. `shows/gait.js` now holds gait tables (walk, pace, trot, canter, gallops, bound, two-legged
  run) and two-bone IK; a foot is planted for its stance and carried back at the body's ground
  speed. Judged from stepped side-on strips made by running the show code outside the engine, not
  in motion. The riders go at about 17 m/s beside a train at speed, faster than any horse or dog,
  so their feet are down only about 15% of the stride.
- Tropics rain "weirdly static": it was falling, but each streak was 0.25 + 0.012 d tall as a
  sigma, a line four to nine metres long in a 16 m column, which reads as a scratch on the glass.
  Now the monsoon's short drops.
- Petals: a scenery may veto an event for the country outside (`biome.suits(show, style, wx,
  terrain)`, asked in events.js when choosing). Japan allows petals only in its spring stretches
  (about a third of the line); the karst has none; the flurry is 150 petals, was 320.
- The murmuration "having an aerial seizure": measured by running the show outside the engine at
  60 frames a second with a 124 bpm kick and timing each bird between frames. Birds moved at a
  median 24 m/s but 155 m/s at the 95th centile (starlings fly about 20), because the raw kick
  pulled the whole cloud in by 30% and back every beat, a density band crossed it every beat, and
  each bar the spine swung to a new heading in 0.6 s. Now the birds ride a spine that follows the
  traced one with a half-second lag, the kick is eased and pulls 4%, the band crosses once a bar,
  turns ease over two bars: 95th centile 22 m/s, accelerations about seventy times lower. It was
  also a tenth of the window wide (one shrink factor for width and height); now about a third.

## 16 December 2026: birds that fly, roads that move, the drafts released

Owner's notes, and what each thing turned out to be:

- **Kites "close or big, wings backwards".** The wing ran straight back from the shoulder and the
  hand was swept a further half of its length; with the long tail it read as a bird flying tail
  first. A bird's arm reaches *forward* to the wrist. `shows/raptors.js` is redrawn: three rows of
  small splats a wing, wrist ahead, hand back to about level, taper, separate fingers. An untapered
  wing seen from above is a plank, so the hand narrows to 0.58.
- **Static hovering birds of prey.** `FLIGHT.SOAR` birds drawn into chunks (wings held, carried
  along a straight line). All removed, from nine sceneries. Big birds now have a third show tier with
  its own clock: the `BIRDS` table in events.js. Draw no big soaring bird into a chunk again.
- **Gulls in straight lines.** Same cause. Gulls and gannets are a raptors kind with `wander`:
  sums of slow swings for the path, bank from the turn, flapping while they climb.
- **Things frozen over the water.** Leaping dolphins, diving gannets and whales' flukes drawn as a
  held moment. Removed (Atlantic, tropics). `breach:dolphins` is the moving one.
- **Splat animals at the run.** `herd` is gone; horse, camel and dogsled riders are not listed. What
  works is an animal drawn by its own scenery in the same detail as the standing ones, *walking*.
- **"Planes, splotchy and low".** Three shows: a single-blob airliner, the jet pair, a low contrail.
  Also they were SOLID, so took the world's motion blur though they keep their place in the window:
  anything in the eye's frame should be SHARP. Outlines are now in `shows/plane.js`; contrails run
  along the top of the window; airliners by day only over the city, motorway, port and estuary.
- **"Vague floating white spots".** Thistledown for certain; spindrift and sea spray looked the same.
  All three removed. **"Colourful flurry"**: eighty one-splat butterflies; now at most eight, with
  four wings and a body.
- **Alps.** No display team (balloons, paragliders, a cloud of choughs). The road's traffic moves.
- **City at night, flat stretches.** Every light swelled a little together, with no change in
  brightness. `lightDeep` (sparkPatch.js): lights rest lower, and two blocks in five flare on each kick.
- **Savannah.** Static birds out; elephants, giraffes, zebra and wildebeest walk by in file and a
  safari truck drives past; flamingo flocks.
- Port, fjord and savannah are released; `drafts.js` and `?drafts=1` are gone.

`traffic.js` moves things through a scenery: a biome gives `traffic` (kinds, gap, lane, build) and
each vehicle or party is its own mesh, with a frame per step of its stride chosen by the distance
covered, so feet do not skate. `check-shows.mjs` runs it, and the birds.

To see one kind of traffic, change the weights in the page: import the biome by the URL in
`performance.getEntriesByType('resource')` (with its `?t=`), or you get a second copy of the module.
