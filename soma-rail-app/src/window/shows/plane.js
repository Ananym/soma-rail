// An aeroplane seen from the side and a little below, for the shows that fly one (jets.js and the
// airliner in events.js): a tapered fuselage in short lengths, swept wings, a fin and a tailplane,
// each a small firm splat, SHARP (an aeroplane keeps its place in the window; with the world's motion
// blur on it, it was a smear). Each piece is [u0, v0, u1, v1, w, tone]: from one point to another, in
// lengths of the aeroplane (u forward, nose at 0.5; v up), w its half width, tone against the body's.
export const AIRLINER = [
  [-0.12, 0.02, 0.0, 0.075, 0.012, 0.6],                                        // the far wing, beyond the fuselage
  [-0.5, 0.035, -0.28, 0.005, 0.022, 0.9], [-0.32, 0, -0.08, 0, 0.042, 1], [-0.12, 0, 0.16, 0, 0.046, 1], [0.12, 0, 0.36, 0, 0.045, 1], [0.33, 0, 0.49, -0.008, 0.028, 1],
  [-0.36, 0.04, -0.49, 0.19, 0.034, 1], [-0.41, 0.02, -0.52, -0.02, 0.012, 0.7],  // the fin, the tailplane
  [0.1, -0.03, -0.1, -0.1, 0.026, 0.62], [-0.08, -0.095, -0.24, -0.15, 0.013, 0.62],   // the near wing
  [0.0, -0.105, 0.09, -0.1, 0.019, 0.5],                                           // an engine
];
export const JET = [
  [-0.2, 0.05, 0.04, 0.015, 0.012, 0.6],
  [0.28, 0, 0.5, -0.008, 0.013, 1], [0.04, 0, 0.33, 0, 0.03, 1], [-0.2, 0, 0.1, 0, 0.034, 1], [-0.43, 0, -0.16, 0, 0.028, 1],
  [0.12, 0.04, 0.27, 0.03, 0.012, 1.6],                                         // the canopy
  [-0.27, 0.04, -0.42, 0.16, 0.03, 1], [-0.35, 0, -0.5, -0.025, 0.012, 0.7],
  [0.1, -0.015, -0.12, -0.055, 0.028, 0.6], [-0.08, -0.05, -0.26, -0.1, 0.014, 0.6],
];
// Writes the pieces from splat i on; -> the next free one. ph: the way it heads (radians); dir: which
// way up that leaves it (1 heading right, -1 left); px: the size of a pixel out there.
export function drawPlane(T, packed, i, pieces, x, y, z, L, ph, dir, col, a, px) {
  const fx = Math.cos(ph), fy = Math.sin(ph), ux = -dir * fy, uy = dir * fx;
  for (const [u0, v0, u1, v1, w, tone] of pieces) {
    const ax = (u0 * fx + v0 * ux) * L, ay = (u0 * fy + v0 * uy) * L, bx = (u1 * fx + v1 * ux) * L, by = (u1 * fy + v1 * uy) * L;
    T.set(packed, i++, x + (ax + bx) / 2, y + (ay + by) / 2, z + (tone < 0.7 ? -1 : 1), Math.hypot(bx - ax, by - ay) * 0.34, Math.max(w * L * 0.62, px * 0.45), 0.02 * L,
      Math.min(0.8, col[0] * tone), Math.min(0.8, col[1] * tone), Math.min(0.8, col[2] * tone), a, Math.atan2(by - ay, bx - ax), T.SHARP);
  }
  return i;
}
