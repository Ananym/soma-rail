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
