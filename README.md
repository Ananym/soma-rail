# Soma Rail

A meditation/focus website that plays [Soma FM](https://somafm.com/) internet radio over the view from a train window. The view is not a video: it is drawn in the browser as you watch, and the music steers it.

## The Gimmick

The page **requires your complete attention**. Any distraction makes the journey falter:

- **Moving your mouse** → the train brakes and the music quietens
- **Switching tabs/windows** → the same
- **Stay still and focused** → after 2 seconds the train pulls away again and the music returns over 5 seconds

Fidget enough and the train stands still, the view sharp and silent. Stay settled to keep moving.

While the mouse is moving an overlay shows the channel list, what is playing, and a few controls for the view:

- **Scenery / Next** queues a tunnel into the next kind of scenery; until the train is out of it the label shows where it is heading, for example "→ Karst". Press Next again while the change is on its way and the destination moves on to the kind after: the tunnel is re-aimed, or, once inside, the country behind the wall is built again. Only when the train is leaving the tunnel is it too late, and the press books another tunnel instead.
- **Dreamlike** switches the surreal version on or off (through a tunnel). Once touched, the channel no longer decides it.
- **Distraction slows train** is on to begin with: moving the mouse or leaving the window brakes the train and quietens the music. Switch it off and the train keeps its speed and the music its volume whatever you do; the overlay still comes and goes with the mouse.
- **Max frame rate** caps the view at 30, 60 or 120 frames a second (60 unless you change it).
- **Splats** sets how much the view is built from: 300k, 600k or 900k splats. It starts at 600k on a desktop and 300k on a phone or tablet; lower it if the view stutters. A change arrives through a tunnel, because the world is rebuilt behind it.

The pointer is a small soft light that dims as you settle and is gone when your distraction reaches zero.

### On a phone or tablet

Where the main pointer is a finger there is no distraction mechanic: touching the screen is how you ask for the controls, not a lapse of attention.

- **Tap** the glass for the overlay. It is laid out as one sheet: what is playing with a **pause** button at the top, the view's controls at the bottom, and under them a **Hide** bar that puts the overlay away at once. A tap on the glass between them does the same, and left alone it fades after seven or eight seconds. The line about supporting SomaFM sits under what is playing.
- **Channel / Change** opens the channel list as a dialog of its own; choosing a channel closes it.
- **Pause** brakes the train to a stop and silences the radio; play pulls away again.
- **In the background** (another app, another tab, the screen locked) the radio stops at once. It starts again by itself when you come back, or asks for a tap where the browser insists on one.
- **Keep screen on** (off unless you switch it on) stops the phone sleeping while the train is running, where the browser allows it.
- The window works **both ways up**. Held upright it is a tall window: a narrower stretch of country than on its side, with much more sky above it and some more ground below.
- A phone starts at 300k splats, half a desktop's (the **Splats** control changes it). That figure is a guess, not a measurement.

## Running Locally

```bash
cd soma-rail-app
npm install
npm run dev
```

Open http://localhost:5173

## The train window

The view is a landscape of Gaussian splats sliding past, under a shader sky, behind a carriage window frame. It needs a browser with WebGL2 and a graphics card behind it. Without WebGL2 the start screen says the view cannot be drawn; where the browser can only draw in software (hardware acceleration switched off or blocked, as on some work laptops and remote desktops) it warns that the view will be very slow and says what to change. Once running, a view that stays under 14 frames a second for twenty seconds puts up a notice offering fewer splats. The radio plays on in every case. The design is in [`docs/procedural-train-window.md`](docs/procedural-train-window.md).

What it does today:

- **Scenery** is generated ahead of the train in chunks and thrown away behind it. Changes of scenery happen inside tunnels.
- **Distraction brakes the train.** Fidget and it slows to a stop, the motion blur shrinking until the view stands sharp and still; settle and it pulls away again. The audio quietens with it. A stopped train costs almost nothing to show: the clock and the music's effects rest, the view is redrawn twice a second, and a hidden tab is not drawn at all.
- **Time of day** is drawn afresh for each stretch of scenery: dawn and dusk (golden hour) about half the time, full day the rest, and night in the city and on the motorway.
- **Music** changes the view. Each SomaFM channel starts in scenery that suits it. A new track queues a tunnel and new scenery: any of the fifteen kinds, with equal odds on every channel, except that the last three kinds seen are left out and the three before those are less likely. The app asks SomaFM what is playing every 8 to 20 seconds, so the tunnel follows a new song closely. The audio is analysed live: each kick or snare makes trees, buildings and lights swell briefly (where the high ground is the scenery, as in karst, the desert and the Himalaya, only chosen things do: houses, trees, boats, tents, never the hills themselves), while people and animals keep their size and brighten for the length of the beat. In the Alps the meadow flowers answer a colour at a time, a different few colours on each beat; over the night motorway the stars flare on each beat, and about every ten seconds a beat lights a constellation for a second or two, the treble makes foliage shimmer and lights twinkle, and the bass makes everything breathe. At night the stars scintillate, a different third of them flares on each beat, and a meteor crosses now and then. In Safari and on iPhones and iPads the analysis is off unless you add `audio=1`, because those browsers can go silent when a radio stream is analysed; the channel and track changes still steer the view there.
- **A few things move on their own**: prayer flags, washing lines and pennants ripple in gusts; vehicles run along the motorway with white headlamps, red tail lamps and amber-sided lorries, three lanes each way at different speeds; mist, smoke, dust and plumes billow slowly; snow, rain and cherry petals fall; wind turbines and a wind pump turn; over the tropics, frigatebirds, pelicans and parrots fly, some the train's way (it overtakes them, so they drift back at about half the land's rate) and some against it (they pass at about twice), flapping now and then; geese cross the autumn lake in a V with a steady beat that runs down the skein; eagles, buzzards, ospreys, owls and vultures hold their wings and make two slow beats every twelve seconds or so; cyclists in Japan and Tuscany and moped riders in the monsoon ride along their lanes at about a sixth of the train's speed. They stop when the train does.
- **Fifteen kinds of scenery** are written in code, each with a plausible and a dreamlike version:
  - **Farmland**: rolling fields, hedges, woods, farms and villages, with sheep and cattle; wheat, barley and oilseed rape standing as plants that sway in a wave with the music's tempo, stubble with round bales, tractors at work and now and then a combine.
  - **Pine forest** with lakes, and its wildlife: red deer, moose, wolf packs, now and then a bear, a fox by the line, an eagle on a dead pine.
  - **Salt flat** with mesas, salt works, a motel, a locomotive graveyard and wild horses.
  - **City at night**, with aircraft above it: airliners on approach, a helicopter with a searchlight, an airship.
  - **Karst**: the Li River. The line runs along the water, and limestone towers rise straight from the far bank and from the river itself, rank behind rank into mist, the nearest overtopping the window, all of it mirrored in jade water. Bamboo rafts with cormorant fishermen, tour boats, wading buffalo; in pockets between the towers, paddies, fishing villages, pagodas and temples.
  - **Desert**: a sand sea with caravans, camps, forts and oases, cactus country, oryx, ostriches, vultures and desert foxes.
  - **Himalaya**: a high valley under a steep mountain wall, with forest and flowering rhododendron on its lower slopes, terraced fields, villages, monasteries, chortens and mani walls by the line, prayer flags, yaks, and parties on the trail.
  - **Night motorway**: an English motorway under a sky of stars, with twelve real constellations that surface one at a time, now and then, on a beat (and, now and then, Stonehenge on its down beyond the road).
  - **Winter**: snow country with lit villages, skaters, a sleigh, a ski lift, reindeer and falling snow.
  - **Japan** below Mount Fuji, in four kinds of country that take turns: steep cedar valleys with a torii and stone steps climbing to a shrine, red bridges and bamboo; terraced rice and tea hills with pickers and farmhouses; a rocky coast with pine islets, a torii standing in the sea and fishing harbours; and small towns with a station, a level crossing, shop fronts and a pagoda. Cherry blossom, maples or summer green by stretch. One Fuji stays with the journey.
  - **Alps**: a Swiss valley in summer, its meadows standing with wildflowers of twenty-four kinds, each drawn in its own shape, in drifts that change along the way, a turquoise glacial river and a winding road with a post bus, tractors and cyclists, chalets with flower boxes, hay barns, villages round a white church, cliffs with waterfalls, a cable car, snowcapped peaks, and cows with bells, goats, ibex, marmots, deer, an eagle, hikers and haymakers.
  - **Monsoon**: northern Vietnam in the rains, under an overcast sky. Rain always falling, flooded paddies mirroring the grey, terraced hillsides, cloud lying on the hills; villages of tube houses with lit signs, a market under tarpaulins, a pagoda, a station with its flag; riders in ponchos on mopeds, planters in conical hats, buffalo, ducks and their herder, sampans and a ferry.
  - **Tuscany**: wine country in late summer sunshine. Vineyards in rows that open and close as the train passes, olive groves, stubble and sunflowers, villas at the head of cypress avenues, stone farmhouses, hill towns with towers, the grape harvest, a long table under a pergola, sheep with a white dog, white cattle, cyclists on the white road, wild boar at dusk.
  - **Autumn lake**: a lake in the Canadian Shield in early October, seen from a line that runs 30 m above the water: along a cliff edge, over a stone viaduct, above a wooded slope or a stepped granite shelf, and now and then through close woods. Maples in scarlet and flame, yellow birch and aspen, russet oak, with dark spruce and pine only as accents; bays, wooded points and granite islands; three ridges of rolling hills behind, and behind those a mountain range with the first snow on its summits; the forest across the water drawn tree by tree, each crown its own colour and answering the beat with the others of that colour; and the far shore, the hills and the mountains mirrored in still water, broken by wind lanes. Log cabins with docks and a pair of chairs, a boathouse, a float plane, rowing boats, canoes, sailing dinghies and pontoon boats with people, marker buoys, rafts of ducks, lily beds, drowned snags, islets, campsites on the far shore, a moose in the shallows, a bear, deer, a beaver lodge, loons, skeins of geese low over the water at about two thirds of the train's speed, a bald eagle hanging below the eye, falling leaves, morning mist.
  - **Tropics**: a coast of palms, a lagoon and overwater bungalows alternating with rainforest (stilt houses, a river with crocodiles, now and then a tiger at the forest edge), seabirds and parrots on the wing, and the odd shower.
  - **Atlantic coast**: the Hebrides or the west of Ireland, from a line on the sea wall. A real sea horizon, breakers on shell-sand strands, skerries with seals, cliffs and stacks, harbours with creel boats and coloured cottages, crofts with peat stacks and sheep, gannets diving, and a lighthouse whose lamp flashes at the tempo.
  - **Estuary**: an industrial estuary at blue hour, low, sparse and wet. Mud flats, creeks and saltmarsh mirroring the afterglow; far across the water, cooling towers under their plumes, a refinery with flare stacks, a container port with cranes, gasholders, a power station, ships and buoys, and a sodium-lit road along the far bank.
  - **Bayou**: Louisiana at dusk, from a trestle over black water. Bald cypress hung with Spanish moss standing in the water with their reflections, lily rafts and reeds, stilt shacks with a porch light, pirogues, egrets, herons and alligators; on higher ground live oaks, an oak alley to a plantation house, shotgun houses and a cemetery of white tombs; a paddle steamer on the river; fireflies after dark.

  People and animals are drawn larger than life, often about twice, because at true size they are a few pixels tall from a train.
- **Photo pieces** made from CC0 photographs stand among the code-made farmland (`soma-rail-app/public/kit/`, credits in its `index.json`).

Tuning parameters, added to the URL (for example `?debug=1&budget=300000`):

| Parameter | Default | Meaning |
| --- | --- | --- |
| `level` | from the channel | Surreal level: `0` plausible, `1` dreamlike |
| `biome` | from the channel | Force one biome: `downs`, `pinewood`, `saltflat`, `nightcity`, `karst`, `dunes`, `himalaya`, `motorway`, `winter`, `fuji`, `tropics`, `alps`, `monsoon`, `tuscany`, `autumn`, `atlantic`, `estuary` or `bayou` |
| `budget` | the overlay's setting | Total splats, for example `450000`; overrides the overlay's Splats control and hides it |
| `kmh` | `100` | Cruising speed |
| `shutter` | `0.02` | Motion-blur length in seconds |
| `blurKeep` | `0.6` | How solid blurred splats stay, 0 to 1 |
| `slot` | drawn per scenery | Start every stretch at one time of day: `dawn`, `day`, `dusk` or `night` |
| `fps` | the overlay's setting | Frame-rate cap, for example `30`; overrides the overlay |
| `hour` | runs | Pin the time of day, 0 to 24 |
| `horizon` | the scenery's own | How far the horizon sits below the middle of the window, `0` to `0.6`; higher gives the sky more room |
| `gold` | `1` | Strength of the warm light at dawn and dusk; `0` turns it off |
| `beat` | `1` | Strength of the swell on each beat; `0` turns it off |
| `sparkle` | `1` | Strength of the treble shimmer and twinkle; `0` turns it off |
| `split` | `1` | Kicks move the big things (trees, buildings) and hats and snares the small ones (lights, flowers); `0` has one pulse move everything |
| `mid` | `1` | Vocals and melody warm and enlarge the lights a little and strengthen the gusts in flags and crops; `0` turns it off |
| `weather` | `1` | Quiet passages thin the rain, the snow and the motorway's traffic; `0` keeps them always full |
| `events` | `1` | A drop or a breakdown in the music sets off an event from that scenery's own list (a train passing on the other track, fireworks on the beat, hot-air balloons, sky lanterns, kites, a herd at the gallop, a skein of geese, petals or leaves or snow on a gust, fireflies, lightning, the aurora, a drone show, a sandstorm, a flock lifting off, a meteor shower); `0` turns them off. `fire=<show>` starts one by hand, with a style after a colon where a show has several (`fire=flurry:leaves`, `fire=herd:reindeer`, `fire=balloons:paraglider`) |
| `chase` | `1` | Lamps in a row flare in turn at the music's tempo while it has a firm lock; `0` rests them |
| `mastLock` | `1` | At full speed the train trims its pace by up to six per cent so that masts pass the middle of the window on the beat, and comes back to that after any slowing; `0` leaves the pace alone |
| `move` | `1` | Strength of the things that move on their own (prayer flags, motorway traffic, mist and plumes); `0` keeps everything still |
| `seed` | random | A tuning aid: the same seed starts in the same scenery (track changes still alter it) |
| `kit` | `1` | `0` leaves out the photo pieces |
| `audio` | automatic | `1` forces music analysis on, `0` turns it off. Automatic means on, except in Safari and iOS browsers |
| `sortMs` | `0` | Least time between depth sorts, in milliseconds. Try `100` if the view hitches |
| `frame` | `1` | `0` hides the window frame |
| `touch` | automatic | `1` forces the phone and tablet behaviour, `0` the desktop behaviour. Automatic means on where the main pointer is a finger |
| `debug` | `0` | `1` shows a readout (surreal level, scenery, time of day, speed, music, and a hitch meter: slow frames in the last 10 seconds and what the worst one spent its time on) and enables keys: `l` surreal level, `b` next biome, `t` new scenery, `g` next time slot, `h` +1 hour, `[` `]` speed. Changes of level and scenery happen at the next tunnel; the readout says what is coming |

Developer scripts, run from `soma-rail-app/`. The ones that take screenshots need [Playwright](https://playwright.dev) installed.

| Script | What it does |
| --- | --- |
| `node scripts/window-shot.cjs out.png "seed=1&hour=12"` | Screenshot the view on its own (`window-harness.html`) |
| `npm run build && node scripts/app-check.cjs` | Start the built app in six cases (the bare URL, a Start click before the stream is known, a tuned run that also presses the overlay's controls, no WebGL2, streams refusing CORS, and an emulated phone: taps, pause, the background, both ways up) and check each runs. `IDLE=1 ONLY=tuned` in front also waits for the train to stop and checks the engine goes idle (several minutes) |
| `node scripts/motion-frames.cjs outDir "biome=motorway&hour=1&kmh=0" --n 24 --dt 0.1` | Capture a run of frames with the motion clock stepped by hand, to look at moving things on a machine too slow to play them |
| `node scripts/pass-strip.mjs out.png "seed=7&biome=saltflat" --x 9013 --d 79` | One object at five angles across a pass, from the left of the frame to the right, in one image: catches things that fall apart when seen from the side |
| `node scripts/biome-preview.mjs out.png "biome=downs&jump=4000&kmh=0"` | Draw the code-made scenery on the CPU in a few seconds, for iterating on a biome |
| `node scripts/check-biomes.mjs` | Test the scenery generators |
| `node scripts/check-rng.mjs` | Check the hash and noise helpers still return exactly the values every world is built from |
| `node scripts/check-audio.mjs` | Test the music analysis |
| `node scripts/check-sky.mjs out.png` | Render the sky at a range of hours |
| `node scripts/build-profiles.mjs` | Regenerate the channel profiles from SomaFM's channel list |
| `node scripts/photo-to-splats.mjs` | Rebuild the photo pieces from their CC0 sources |

## Credits

- Music streaming by [Soma FM](https://somafm.com/) - please [support them](https://somafm.com/support/)
- Photo pieces in the view are derived from CC0 panoramas on [Poly Haven](https://polyhaven.com) by Andreas Mischok, Alexander Scholten, Jacopo Voltolina, Dimitrios Savva, Jarod Guest and Alex Radosnov
- Splat rendering by [Spark](https://sparkjs.dev) and [three.js](https://threejs.org)
