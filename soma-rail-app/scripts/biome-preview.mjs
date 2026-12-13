// A fast CPU preview of the code-made scenery: the same chunking, camera, projection, haze and
// motion blur as engine.js and sparkPatch.js, drawn back to front into a PNG in a second or two.
// It has no sky, frame or photo pieces and is not pixel-exact; use it to iterate on a biome, then
// confirm in the browser with window-shot.cjs.
//   node scripts/biome-preview.mjs out.png "seed=7&biome=downs&level=0&budget=300000&jump=4000&kmh=0" [WxH]
//   extra options: beat=<mast spacing m>, tint=r,g,b (time-of-day tint), hour=<0..24 passed to generators>
//   night: add  tint=0.2,0.22,0.3&haze=0.02,0.03,0.06&hour=23  (splats with a channel >= 0.97 are lights and keep their colour)
//   for finding out what a patch of the picture is made of:
//     proto=/abs/path/copy.js  draw a copy of a biome file instead of the registered one (its first export named
//                              ...Biome). Give a pass's splats a loud colour in the copy, or set palette.underlay
//                              to pure green, and the picture says which pass drew a patch, or that nothing did.
//     beatSeq=0..3             the tree groups' beat, pinned at its peak (MOVE.GROVE and MOVE.BEAT swell 1.42x; no hop, no glow)
//     tags=1                   colour splats by tree group, grey for MOVE.STILL, everything else dimmed
import fs from 'fs';
import zlib from 'zlib';
const APP = new URL('../src/window', import.meta.url).href;
const { getBiome } = await import(`${APP}/biomes/index.js?${Date.now()}`);
const { LAYERS, CAMERA_HEIGHT, neededChunks, expectedActive, shareOf } = await import(`${APP}/layers.js`);
const { makeTerrain } = await import(`${APP}/terrain.js`);
const { hashInts, hashString, makeRng } = await import(`${APP}/rng.js`);
const { LEVELS } = await import(`${APP}/director.js`);

const out = process.argv[2];
const q = new URLSearchParams(process.argv[3] || '');
const [W, H] = (process.argv[4] || '960x540').split('x').map(Number);
const seed = hashString(q.get('seed') || '7');
const proto = q.get('proto') && await import(q.get('proto') + '?' + Date.now());
const biome = proto ? proto[Object.keys(proto).find((k) => k.endsWith('Biome'))] : getBiome(q.get('biome') || 'downs');
const BSEQ = q.has('beatSeq') ? Number(q.get('beatSeq')) : null, TAGS = q.get('tags') === '1';
const level = Number(q.get('level') || 0);
const budget = Number(q.get('budget') || 300000);
const travelled = Number(q.get('jump') || 0);
const kmh = Number(q.has('kmh') ? q.get('kmh') : 100);
const beat = Number(q.get('beat') || 56);
const blurKeep = 0.6, shutter = 1 / 50;
const fov = 50, LEAD = 60;
const tanV = Math.tan((fov * Math.PI) / 360), tanH = tanV * (W / H);
const f = (H / 2) / tanV;
const terrain = makeTerrain(seed, biome.terrain);
const hazeDist = biome.hazeDist || 3000;
const haze = q.has('haze') ? q.get('haze').split(',').map(Number) : [0.72, 0.8, 0.88];
const tint = q.has('tint') ? q.get('tint').split(',').map(Number) : [1, 1, 1];
const motion = (kmh / 3.6) * shutter;

const splats = [];
let genMs = 0;
const only = q.get('layers') ? q.get('layers').split(',') : null;
for (const layer of LAYERS) {
  if (only && !only.includes(layer.name)) continue;
  const { first, last } = neededChunks(layer, travelled, tanH, LEAD);
  const count = Math.max(200, Math.round((budget * shareOf(layer, biome)) / expectedActive(layer, tanH, LEAD)));
  for (let index = first; index <= last; index++) {
    const x0 = index * layer.chunkLen;
    const ctx = {
      rng: makeRng(hashInts(seed, layer.name.length * 131 + layer.name.charCodeAt(0), index)),
      x0, length: layer.chunkLen, zNear: layer.zNear, zFar: layer.zFar, count, index, terrain, palette: biome.palette,
      dials: { ...LEVELS[level] }, level, beatMetres: beat, layer: layer.name, seed, hour: Number(q.get("hour") || 12),
    };
    const emit = (x, y, z, sx, sy, sz, r, g, b, o = 1, qx = 0, qy = 0, qz = 0, qw = 1, kind = 10, mv = 0) => {
      const cls = mv & 15, grp = (mv >> 4) & 3;
      // a vehicle's body (kit.js trafficBody): the shader shows a marker only where a vehicle is. Here
      // every other 48 m cell of the lane holds one, standing still: a car, or a lorry in lane 2.
      if (cls >= 2 && cls <= 4 && b > 0.9 && r < 0.5) {
        const wxb = x0 + x, cell = Math.floor(wxb / 48), fb = (wxb / 48 - cell - 0.5) * 48, part = Math.round(sz * 50);
        const lorry = cls === 4 && cell % 4 === 0, halfL = lorry ? 6.5 : 2.1;
        if (cell % 2) return;
        const show = part === 1 ? Math.abs(fb) < halfL : part === 2 ? (lorry ? fb > halfL - 2.4 && fb < halfL : fb > -1.5 && fb < 0.55)
          : part === 3 ? lorry && fb > -halfL && fb < halfL - 2.9 : Math.abs(Math.abs(fb) - (halfL - 1)) < 0.6;
        if (!show) return;
        const h1 = Math.abs(Math.sin(cell * 12.9898) * 43758.5453) % 1, h2 = Math.abs(Math.sin(cell * 78.233) * 43758.5453) % 1;
        const paint = [0.25 + 0.4 * h1, 0.25 + 0.4 * h2, 0.3 + 0.3 * ((h1 + h2) % 1)];
        const c = part === 2 && !lorry ? [0.05, 0.06, 0.08] : part === 3 ? [0.62, 0.62, 0.6] : part === 4 ? [0.03, 0.03, 0.03] : paint;
        splats.push([x0 + x, y, z, sx, sy, 0.85, Math.min(0.95, c[0] * 2.6), Math.min(0.95, c[1] * 2.6), Math.min(0.95, c[2] * 2.6), 1, qx, qy, qz, qw]);
        return;
      }
      // (as sparkPatch.js lights tree group g: fract(g / 4 + beatSeq * 0.382) <= 0.4)
      if (BSEQ != null && (cls === 6 || (cls === 15 && ((grp * 0.25 + BSEQ * 0.382) % 1) <= 0.4))) { sx *= 1.42; sy *= 1.42; sz *= 1.42; y += 0.3 * sy; }
      if (TAGS) { const t = cls === 15 ? [[0.95, 0.25, 0.15], [0.95, 0.47, 0.43], [0.95, 0.69, 0.71], [0.95, 0.91, 0.99]][grp] : cls === 13 ? [0.2, 0.2, 0.2] : null; if (t) { r = t[0]; g = t[1]; b = t[2]; } else { r *= 0.3; g *= 0.3; b *= 0.3; } }
      if (cls === 4 && Math.max(r, g, b) < 0.86) sz = sy;   // (as sparkPatch.js: a flying piece is round across, its thin axis only carried the lift)
      splats.push([x0 + x, y, z, sx, sy, sz, r, g, b, o, qx, qy, qz, qw]);
    };
    const t0 = performance.now();
    const gen = (biome.generators[layer.name])(ctx, emit);
    while (!gen.next().done);
    genMs += performance.now() - t0;
  }
}
// a biome's backdrop (its one great far thing, which stays with the journey: see engine.js)
if (biome.backdrop && (!only || only.includes('backdrop'))) {
  const B = biome.backdrop, P = B.pose(travelled, seed, tanH);
  const cy = Math.cos(P.yaw), sy = Math.sin(P.yaw), hq = [0, Math.sin(P.yaw / 2), 0, Math.cos(P.yaw / 2)];
  const ctx = {
    rng: makeRng(hashInts(seed, 7717)), x0: B.x0, length: B.length, zNear: B.zNear, zFar: B.zFar, count: Math.max(200, Math.round(budget * (B.share || 0.1))), index: 0,
    terrain, palette: biome.palette, dials: { ...LEVELS[level] }, level, beatMetres: beat, layer: 'backdrop', seed, hour: Number(q.get('hour') || 12),
  };
  const emit = (x, y, z, sx, sY, sz, r, g, b, o = 1, qx = 0, qy = 0, qz = 0, qw = 1) => {
    const lx = B.x0 + x, lz = z + B.pivot;
    // turn about the pivot, then stand it P.x to the right of straight ahead
    const wx = travelled + P.x + lx * cy + lz * sy, wz = -lx * sy + lz * cy - B.pivot;
    const rq = [hq[3] * qx + hq[1] * qz, hq[3] * qy + hq[1] * qw, hq[3] * qz - hq[1] * qx, hq[3] * qw - hq[1] * qy];
    splats.push([wx, y, wz, sx, sY, sz, r, g, b, o, rq[0], rq[1], rq[2], rq[3]]);
  };
  const t0 = performance.now();
  const gen = B.generate(ctx, emit);
  while (!gen.next().done);
  genMs += performance.now() - t0;
}
// a show from events.js, held at eventT seconds after it began (fire=<show>[:style[:key=val,...]]; show=<file url> first
// registers a show module that events.js does not list yet). The music it hears: pulse=0..1 (the beat and both band
// pulses), mid=0..1, bpm= and chase=<beats> (the beat clock; bpm alone leaves it at 0), stars=1 for a starry sky.
if (q.get('fire')) {
  const THREE = await import('three');
  const { createEvents } = await import(`${APP}/events.js?${Date.now()}`);
  const meshes = new Set(), rec = (c, s, r, a, col) => [c.x, c.y, c.z, s.x, s.y, s.z, col.r, col.g, col.b, a, r.x, r.y, r.z, r.w];
  class PackedSplats {
    constructor() { this.numSplats = 0; this.packedArray = new Uint32Array(64); this.recs = []; }
    ensureSplats(n) { if (this.packedArray.length < n * 4) { const a = new Uint32Array(Math.max(n * 4, this.packedArray.length * 2)); a.set(this.packedArray); this.packedArray = a; } }
    setSplat(i, c, s, r, a, col) { this.ensureSplats(i + 1); this.recs[i] = rec(c, s, r, a, col); this.packedArray[i * 4] = (Math.round(Math.min(1, Math.max(0, a)) * 255) << 24) >>> 0; }
    pushSplat(...v) { this.setSplat(this.numSplats, ...v); this.numSplats++; }
    dispose() {}
  }
  class SplatMesh { constructor({ packedSplats }) { this.packed = packedSplats; this.position = { x: 0, y: 0, z: 0 }; this.visible = true; } updateVersion() {} dispose() {} }
  const num = (k, d = 0) => (q.has(k) ? Number(q.get(k)) : d);
  const eventT = num('eventT', 3), speed = kmh / 3.6, pulse = num('pulse');
  const S = {
    seed, travelled: travelled - speed * eventT, speed, time: 100, event: null, tunnel: null, beat: pulse, beatBig: pulse, beatSmall: pulse, mid: num('mid'),
    chase: num('chase'), chaseOn: num('bpm') ? 1 : 0, bpm: num('bpm'), energy: num('energy', 0.5), sparkle: num('sparkle'),
  };
  const params = { events: 1, fire: q.get('fire'), eventT };
  const sky = { lightTint: { r: tint[0], g: tint[1], b: tint[2] }, stars: () => num('stars'), shower: () => 6, showerAt() {} };
  const events = createEvents({ THREE, SplatMesh, PackedSplats, scene: { add: (m) => meshes.add(m), remove: (m) => meshes.delete(m) }, sky, director: { state: S, fireEvent() {} }, params, reducedMotion: false });
  if (q.get('show')) { const m = await import(q.get('show') + '?' + Date.now()); events.register(m.default || m); }
  events.update({ dt: 1 / 60, running: true, stopped: false, biome, terrain, tanHalfH: tanH, tanHalfV: tanV, shift: 0 });
  let n = 0;
  for (const m of meshes) {
    if (!m.visible) continue;
    for (let i = 0; i < m.packed.numSplats; i++) {
      const r = m.packed.recs[i];
      if (!r || r[9] <= 0) continue;
      const a8 = m.packed.packedArray[i * 4] >>> 24, sharp = (a8 & 6) === 6 && ((m.packed.packedArray[i * 4] >>> 8) & 1) === 1;   // (events.js SHARP)
      const sp = r.slice(); sp[0] += travelled + m.position.x; sp[14] = sharp ? 0.2 : 1;
      splats.push(sp); n++;
    }
  }
  console.log('show', JSON.stringify(events.stats()), 'splats in view list', n, 'look', JSON.stringify(events.look()));
}
// sort far to near
splats.sort((a, b) => a[2] - b[2]);
const img = new Float32Array(W * H * 3);
for (let y = 0; y < H; y++) {
  const t = Math.min(1, Math.max(0, ((H - y) / H - 0.45) / 0.55)); const s = t * t * (3 - 2 * t);
  for (let x = 0; x < W; x++) { const i = (y * W + x) * 3; img[i] = 0.72 + (0.25 - 0.72) * s; img[i + 1] = 0.8 + (0.45 - 0.8) * s; img[i + 2] = 0.88 + (0.8 - 0.88) * s; }
  // the engine's underlay below the horizon: haze at the horizon to palette.underlay * tint a little
  // way down. It is what shows through a hole in the land.
  if (y >= H / 2) {
    const ul = (biome.palette && (biome.palette.underlay || biome.palette.ground)) || [0.3, 0.38, 0.2];
    const v = (y + 0.5 - H / 2) / (H / 2), tt = Math.min(1, v / 0.3), k = tt * tt * (3 - 2 * tt);
    for (let x = 0; x < W; x++) { const i = (y * W + x) * 3; for (let c = 0; c < 3; c++) img[i + c] = haze[c] + (ul[c] * tint[c] - haze[c]) * k; }
  }
}
let drawn = 0;
for (const sp of splats) {
  const [wx, y, z, sx, sy, sz, r, g, b, o, qx, qy, qz, qw] = sp;
  const X = wx - travelled, Y = y - CAMERA_HEIGHT, Z = -z;   // Z = depth > 0
  if (Z < 0.1) continue;
  // rotation matrix
  const xx = qx * qx, yy = qy * qy, zz = qz * qz, xy = qx * qy, xz = qx * qz, yz = qy * qz, wxq = qw * qx, wy = qw * qy, wz = qw * qz;
  const R = [1 - 2 * (yy + zz), 2 * (xy - wz), 2 * (xz + wy), 2 * (xy + wz), 1 - 2 * (xx + zz), 2 * (yz - wxq), 2 * (xz - wy), 2 * (yz + wxq), 1 - 2 * (xx + yy)];
  const S = [sx * sx, sy * sy, sz * sz];
  const C = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i * 3 + j] = R[i * 3] * R[j * 3] * S[0] + R[i * 3 + 1] * R[j * 3 + 1] * S[1] + R[i * 3 + 2] * R[j * 3 + 2] * S[2];
  // screen: u = f X / Z, v = -f Y / Z (z in splat coords is -Z, so dZ/dz = -1)
  const J = [f / Z, 0, f * X / (Z * Z), 0, -f / Z, -f * Y / (Z * Z)];
  // J acts on (x, y, z) where z = -Z: du/dz = du/dZ * dZ/dz = -(-f X / Z^2) = f X / Z^2
  const JC = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) JC[i * 3 + j] = J[i * 3] * C[j] + J[i * 3 + 1] * C[3 + j] + J[i * 3 + 2] * C[6 + j];
  let a = JC[0] * J[0] + JC[1] * J[1] + JC[2] * J[2] + 0.3;
  const bb = JC[0] * J[3] + JC[1] * J[4] + JC[2] * J[5];
  const d = JC[3] * J[3] + JC[4] * J[4] + JC[5] * J[5] + 0.3;
  const detOrig = a * d - bb * bb;
  const mpx = f * motion * (sp[14] ?? 1) / Z;
  a += (mpx * mpx) / 12;
  const det = a * d - bb * bb;
  const blurAdjust = Math.sqrt(Math.max(0, detOrig / det)) * (1 - blurKeep) + blurKeep;
  const u0 = W / 2 + f * X / Z, v0 = H / 2 - f * Y / Z;
  const rx = 3 * Math.sqrt(a), ry = 3 * Math.sqrt(d);
  if (u0 + rx < 0 || u0 - rx > W || v0 + ry < 0 || v0 - ry > H) continue;
  const ia = d / det, ib = -bb / det, id = a / det;
  const hz = 1 - Math.exp(-Z / hazeDist);
  const glow = Math.max(r, g, b) >= 0.97 ? 1 : 0;
  const cr = (r * (glow ? 1 : tint[0])) * (1 - hz) + haze[0] * hz, cg = (g * (glow ? 1 : tint[1])) * (1 - hz) + haze[1] * hz, cb = (b * (glow ? 1 : tint[2])) * (1 - hz) + haze[2] * hz;
  const op = o * blurAdjust;
  const xa = Math.max(0, Math.floor(u0 - rx)), xb = Math.min(W - 1, Math.ceil(u0 + rx));
  const ya = Math.max(0, Math.floor(v0 - ry)), yb = Math.min(H - 1, Math.ceil(v0 + ry));
  for (let py = ya; py <= yb; py++) {
    const dy = py + 0.5 - v0;
    for (let px = xa; px <= xb; px++) {
      const dx = px + 0.5 - u0;
      const e = ia * dx * dx + 2 * ib * dx * dy + id * dy * dy;
      if (e > 9) continue;
      const al = Math.min(0.99, op * Math.exp(-0.5 * e));
      const i = (py * W + px) * 3;
      img[i] += (cr - img[i]) * al; img[i + 1] += (cg - img[i + 1]) * al; img[i + 2] += (cb - img[i + 2]) * al;
    }
  }
  drawn++;
}
// PNG
const raw = Buffer.alloc((W * 3 + 1) * H);
for (let y = 0; y < H; y++) {
  raw[y * (W * 3 + 1)] = 0;
  for (let x = 0; x < W * 3; x++) raw[y * (W * 3 + 1) + 1 + x] = Math.max(0, Math.min(255, Math.round(Math.pow(Math.min(1, img[y * W * 3 + x]), 1) * 255)));
}
const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc = (buf) => { let c = -1; for (const x of buf) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
fs.writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
console.log(`${out}: ${splats.length} splats, ${drawn} drawn, gen ${genMs.toFixed(0)} ms`);
