// Runs every show in the EVENTS table of src/window/events.js through its whole life, headless, in
// every scenery that lists it and at every hour it is listed for (day, dusk, night), with a tempo
// and without. A show fails if it throws, writes a splat that is not a number or beyond its own
// block, runs past two minutes, or uses more than 6,000 splats (the passing train is the big one, at 5,000). Then it prints, per scenery, how many
// highlights (drop), calm set pieces and ambient shows there are at each hour, and fails a scenery
// with no highlight or fewer than three ambient shows at an hour it can be seen at.
// The big birds (BIRDS) and whatever a scenery has on the move (traffic.js) are run as well.
//   node scripts/check-shows.mjs            (ONLY=<scenery> for one)
const APP = new URL('../src/window', import.meta.url).href;
const THREE = await import('three');
const { createEvents } = await import(`${APP}/events.js`);
const { BIOMES } = await import(`${APP}/biomes/index.js`);
const { makeTerrain } = await import(`${APP}/terrain.js`);
const { hashString } = await import(`${APP}/rng.js`);

let faults = 0, runs = 0, bad = '';
const fault = (m) => { faults++; if (faults < 40) console.log('FAIL', m); };
class PackedSplats {
  constructor() { this.numSplats = 0; this.cap = 0; this.packedArray = new Uint32Array(256); }
  ensureSplats(n) { this.cap = Math.max(this.cap, n); if (this.packedArray.length < n * 4) { const b = new Uint32Array(n * 4); b.set(this.packedArray); this.packedArray = b; } }
  setSplat(i, c, s, r, a, col) {
    if (i >= this.cap) bad = `splat ${i} beyond its block of ${this.cap}`;
    for (const v of [c.x, c.y, c.z, s.x, s.y, s.z, a, col.r, col.g, col.b, r.x, r.y, r.z, r.w]) if (!Number.isFinite(v)) bad = `a value that is not a number in splat ${i}`;
  }
  pushSplat(...v) { this.ensureSplats(this.numSplats + 1); this.setSplat(this.numSplats, ...v); this.numSplats++; }
  dispose() {}
}
class SplatMesh { constructor({ packedSplats }) { this.packed = packedSplats; this.position = new THREE.Vector3(); this.quaternion = new THREE.Quaternion(); this.visible = true; } updateVersion() {} dispose() {} }
const TINT = { d: 1, k: 0.55, n: 0.25 }, tanV = Math.tan((25 * Math.PI) / 180);
const seed = hashString('7');

function life(biome, terrain, entry, phase, bpm, n) {
  const [show, , , style = '', opt = {}] = entry, speed = 100 / 3.6;
  const S = { seed: seed + n, travelled: 3000 + 977 * n, speed, time: 100, event: null, tunnel: null, beat: 0, beatBig: 0, beatSmall: 0, mid: 0, chase: 0, chaseOn: bpm ? 1 : 0, bpm, energy: 0.5, sparkle: 0 };
  const fire = `${show}:${style}:${Object.entries(opt).map(([k, v]) => `${k}=${v}`).join(',')}`;
  const params = { events: 1, fire, eventT: -1 }, t0 = TINT[phase];
  const sky = { lightTint: { r: t0, g: t0, b: t0 }, stars: () => (phase === 'n' ? 1 : 0), shower: () => 6, showerAt() {} };
  const ev = createEvents({ THREE, SplatMesh, PackedSplats, scene: { add() {}, remove() {} }, sky, director: { state: S, fireEvent() {} }, params, reducedMotion: false });
  const ctx = () => ({ dt: 1 / 30, running: true, stopped: false, biome, terrain, tanHalfH: tanV * 16 / 9, tanHalfV: tanV, shift: 0 });
  let t = 0, most = 0;
  bad = '';
  try {
    ev.update(ctx());
    for (let st; (st = ev.stats()) && st.kind && t < 130;) {
      most = Math.max(most, st.splats || 0);
      t += 1 / 30; S.time += 1 / 30; S.travelled += speed / 30;
      S.beat = Math.max(0, 1 - ((t * 2) % 1) * 5); S.beatBig = Math.floor(t * 2) % 2 ? 0.45 * S.beat : S.beat; S.beatSmall = S.beat; S.mid = 0.5 + 0.5 * Math.sin(t);
      if (bpm) S.chase = (t * bpm) / 60;
      ev.update(ctx());
    }
  } catch (e) { bad = 'threw ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e); }
  ev.dispose();
  const what = `${biome.name} ${fire} at ${phase}${bpm ? ', 120 bpm' : ', no tempo'}`;
  runs++;
  if (bad) fault(`${what}: ${bad}`);
  else if (t >= 130) fault(`${what}: still running after two minutes`);
  else if (most > 6000) fault(`${what}: ${most} splats`);
  return t;
}

// Two minutes of a scenery's traffic: some of it in view, all of it numbers, none of it through another going its way.
function traffic(biome, terrain) {
  const S = { seed, travelled: 3000, tunnel: null }, meshes = new Set(), K = biome.traffic;
  const scene = { add: (m) => meshes.add(m), remove: (m) => meshes.delete(m) };
  const ev = createEvents({ THREE, SplatMesh, PackedSplats, scene, sky: { lightTint: { r: 1, g: 1, b: 1 }, stars: () => 0 }, director: { state: S }, params: { events: 0 }, reducedMotion: false });
  let seen = 0, most = 0, slow = 0;
  bad = '';
  for (let i = 0; i < 3600; i++) {
    S.travelled += 25 / 30;
    const t0 = performance.now();
    ev.update({ dt: 1 / 30, running: true, stopped: false, biome, terrain, tanHalfH: tanV * 16 / 9, tanHalfV: tanV, shift: 0 });
    if (i > 5) slow = Math.max(slow, performance.now() - t0);
    const vis = [...meshes].filter((m) => m.visible);
    if (vis.length) seen++;
    most = Math.max(most, vis.length);
    for (const m of vis) if (![...m.position.toArray(), m.quaternion.x, m.quaternion.w].every(Number.isFinite)) bad = 'a vehicle with no place';
  }
  ev.dispose(); runs++;
  if (bad) fault(`${biome.name} traffic: ${bad}`);
  if (seen < 900) fault(`${biome.name} traffic: something in view only ${Math.round(seen / 36)}% of the time`);
  if (meshes.size) fault(`${biome.name} traffic: ${meshes.size} meshes left behind`);
  console.log(`${biome.name} traffic (${Object.keys(K.kinds).join(', ')}): in view ${Math.round(seen / 36)}% of the time, at most ${most} at once, slowest frame ${slow.toFixed(1)} ms`);
}

const probe = createEvents({ THREE, SplatMesh, PackedSplats, scene: { add() {}, remove() {} }, sky: { lightTint: { r: 1, g: 1, b: 1 }, stars: () => 0 }, director: { state: { event: null } }, params: {}, reducedMotion: false });
const EVENTS = probe.table();
// the hours a scenery can be seen at: one with its own window of hours that holds the clock inside
// it (the night sceneries) is only ever seen then
const phasesOf = (b) => (b.hours && b.holdHours ? (b.hours[0] >= 17 || b.hours[1] <= 7 ? ['k', 'n'] : ['d', 'k']) : ['d', 'k', 'n']);
for (const [name, biome] of Object.entries(BIOMES)) {
  if (name === 'placeholder' || (process.env.ONLY && process.env.ONLY !== name)) continue;
  const tbl = EVENTS[name];
  if (!tbl) { fault(`${name}: no entry in the EVENTS table`); continue; }
  const terrain = makeTerrain(seed, biome.terrain);
  const count = { drop: {}, calm: {}, ambient: {} };
  let n = 0;
  for (const tier of ['drop', 'calm', 'ambient']) {
    for (const entry of tbl[tier] || []) {
      for (const phase of (entry[2] || 'dkn')) {
        count[tier][phase] = (count[tier][phase] || 0) + 1;
        life(biome, terrain, entry, phase, n % 2 ? 0 : 120, n++);
      }
    }
  }
  // the big birds (they count for one ambient show at an hour they fly), and what is on the move (traffic.js)
  const birds = probe.birds()[name];
  for (const [style, w, when, opt] of birds ? birds.list : []) for (const phase of when) life(biome, terrain, ['raptors', w, when, style, opt], phase, n % 2 ? 0 : 120, n++);
  if (birds) for (const p of ['d', 'k']) if (birds.list.some((b) => b[2].includes(p))) count.ambient[p] = (count.ambient[p] || 0) + 1;
  if (biome.traffic) traffic(biome, terrain);
  const row = (tier) => ['d', 'k', 'n'].map((p) => `${p} ${count[tier][p] || 0}`).join(', ');
  console.log(`${name}: highlights ${row('drop')}; calm ${row('calm')}; ambient ${row('ambient')}`);
  for (const p of phasesOf(biome)) {
    if (!count.drop[p]) fault(`${name}: no highlight at ${p}`);
    if ((count.ambient[p] || 0) < 3) fault(`${name}: only ${count.ambient[p] || 0} ambient shows at ${p}`);
  }
}
console.log(`${runs} runs, ${faults} failures`);
process.exit(faults ? 1 : 0);
