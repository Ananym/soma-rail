// What moves about in a scenery on its own way: vehicles and cyclists on the Alps' road, elephants,
// giraffes, zebra and wildebeest walking over the savannah, a safari truck. Not a show: part of the
// country, there for as long as the scenery is. A scenery that has any gives `traffic`:
//   kinds   { name: { w: weight, v: [least, most] m/s, len: m it takes up, stride: m covered in one
//           cycle of its frames (0 or none: it has one frame), steps: how many frames } }
//   gap     [least, most] metres between one and the next going the same way
//   lane(wx, dir, terrain) -> { d, y }: where the lane running dir (1 the train's way) lies at world
//           x, or null where nothing can go (a river, a village)
//   build(kind, seed, phase, dir) -> the splats of one frame (phase 0..1) about its own middle on the
//           ground, heading along dir * x: a list of [x, y, z, sx, sy, sz, r, g, b, opacity, qx, qy, qz, qw]
// They are drawn by the scenery's own code, so they match what stands beside them. A thing that
// walks or pedals has a frame for each step of its cycle, shown by the distance it has covered, so
// its feet do not skate. Each is a mesh of its own, moved every frame along its lane, turned and
// tipped with it; one that catches up another slows to its pace. SHARP: they go nearly the train's
// way, or stand out against it. They stop when the train stands, as everything else in the view does.
const REACH = 190, VARIANTS = 3;   // metres either side of the eye that are kept filled (well out of sight); looks of a kind

export function createTraffic(T) {
  const { THREE, PackedSplats, S, pushQ, meshOf, drop, touched, hashInts, makeRng, SHARP } = T;
  const cache = new Map();                         // the frames built so far: `${kind}:${dir}:${look}` -> { frames, n, lists }
  const Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
  let list = [], of = null, terr = null, serial = 0;

  const remove = (o) => { if (o.mesh) drop(o.mesh, o.packed); o.mesh = null; };
  function clear() { list.forEach(remove); list = []; cache.clear(); of = null; }

  // One more frame of this look, if there are any left to build (a frame at a time, so that it never holds up the picture).
  function buildSome(F) {
    if (F.frames) return true;
    F.lists.push(F.K.build(F.kind, F.seed, F.lists.length / F.steps, F.dir));
    if (F.lists.length < F.steps) return false;
    F.n = Math.max(...F.lists.map((l) => l.length));
    F.frames = F.lists.map((l) => {
      const p = new PackedSplats();
      p.ensureSplats(F.n);
      for (const s of l) pushQ(p, s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7], s[8], s[9], s[10], s[11], s[12], s[13], SHARP);
      for (let i = l.length; i < F.n; i++) T.push(p, 0, 0, 0, 0.001, 0.001, 0.001, 0, 0, 0, 0);
      const a = p.packedArray.slice(0, F.n * 4);
      p.dispose();
      return a;
    });
    F.lists = null;
    return true;
  }
  function make(K, dir, x) {
    const r = makeRng(hashInts(S.seed, 7105, ++serial)), names = Object.keys(K.kinds);
    let w = r() * names.reduce((s, k) => s + K.kinds[k].w, 0), kind = names[0];
    for (const k of names) { w -= K.kinds[k].w; if (w < 0) { kind = k; break; } }
    const k = K.kinds[kind], look = Math.floor(r() * VARIANTS), key = `${kind}:${dir}:${look}`;
    if (!cache.has(key)) cache.set(key, { K, kind, dir, seed: hashInts(S.seed, 7106, look, kind.length * 31 + kind.charCodeAt(0)), steps: k.stride ? k.steps || 8 : 1, lists: [], frames: null });
    return { kind, dir, x, v: k.v[0] + (k.v[1] - k.v[0]) * r(), len: k.len, stride: k.stride || 0, gap: K.gap[0] + (K.gap[1] - K.gap[0]) * r(), went: 20 * r(), F: cache.get(key), mesh: null, shown: -1 };
  }

  // Once a frame (events.js update, with its ctx).
  function update(ctx) {
    const K = ctx.biome.traffic, t = ctx.rawTerrain || ctx.terrain;
    if (!K || !t) { if (of) clear(); return; }
    if (of !== K || terr !== t) { clear(); of = K; terr = t; }
    const eye = S.travelled, inside = S.tunnel && S.tunnel.phase === 'inside', dt = ctx.running && !ctx.stopped && !T.reducedMotion ? Math.min(0.1, ctx.dt) : 0;
    for (const dir of [1, -1]) {
      const lane = list.filter((o) => o.dir === dir).sort((a, b) => dir * (b.x - a.x));   // the leader first
      lane.forEach((o, i) => {
        const lead = lane[i - 1], room = lead ? dir * (lead.x - o.x) - (lead.len + o.len) / 2 - 4 : 1e9;
        const v = lead && room < 12 ? Math.min(o.v, Math.max(0, lead.now + (room - 4) * 0.5)) : o.v;
        o.now = v; o.x += dir * v * dt; o.went += v * dt;
      });
      // (filled from both ends, out of sight: the train may be gaining on them or they on it)
      const xs = lane.map((o) => o.x);
      let hi = xs.length ? Math.max(...xs) : eye - REACH, lo = xs.length ? Math.min(...xs) : 0;
      for (let k = 0; k < 20 && hi < eye + REACH; k++) { const o = make(K, dir, 0); hi += o.gap; o.x = hi; list.push(o); if (!xs.length && !k) lo = hi; }
      for (let k = 0; k < 20 && lo > eye - REACH; k++) { const o = make(K, dir, 0); lo -= o.gap; o.x = lo; list.push(o); }
    }
    let built = false;
    list = list.filter((o) => {
      const X = o.x - eye;
      if (Math.abs(X) > REACH + K.gap[1] + 40) { remove(o); return false; }
      if (!o.F.frames) { if (built) return true; built = true; if (!buildSome(o.F)) return true; }
      const at = K.lane(o.x, o.dir, t), see = at && !inside && Math.abs(X) < ctx.tanHalfH * at.d * 1.15 + o.len;
      if (!see) { if (o.mesh) o.mesh.visible = false; return true; }
      if (!o.mesh) {
        o.packed = new PackedSplats(); o.packed.ensureSplats(o.F.n);
        for (let i = 0; i < o.F.n; i++) T.push(o.packed, 0, 0, 100, 0.01, 0.01, 0.01, 0, 0, 0, 0);
        o.mesh = meshOf(o.packed);
      }
      const n = o.F.frames.length, f = o.stride ? Math.floor((((o.went / o.stride) % 1) + 1) % 1 * n) : 0;
      if (f !== o.shown) { o.packed.packedArray.set(o.F.frames[f]); touched(o.mesh, o.packed); o.shown = f; }
      // set on the lane, turned along it and tipped with the slope
      const a = K.lane(o.x - 2.5, o.dir, t) || at, b = K.lane(o.x + 2.5, o.dir, t) || at;
      q1.setFromAxisAngle(Y, Math.atan2(b.d - a.d, 5)); q2.setFromAxisAngle(Z, Math.atan2(b.y - a.y, 5));
      o.mesh.quaternion.copy(q1).multiply(q2);
      o.mesh.position.set(X, at.y, -at.d);
      o.mesh.visible = true;
      return true;
    });
  }
  return { update, clear, count: () => list.filter((o) => o.mesh && o.mesh.visible).length };
}
