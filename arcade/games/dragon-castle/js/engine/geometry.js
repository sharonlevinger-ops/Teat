// Geometry helpers shared by the engine and by table definitions.

/** Points along a circular arc. Angles in radians, screen coords (y down). */
export function arc(cx, cy, r, a0, a1, segments = 24) {
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const a = a0 + (a1 - a0) * (i / segments);
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

/** Closest point on segment AB to P. Returns [x, y, t]. */
export function closestOnSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax, aby = by - ay;
  const len2 = abx * abx + aby * aby;
  let t = len2 > 0 ? ((px - ax) * abx + (py - ay) * aby) / len2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return [ax + abx * t, ay + aby * t, t];
}

/** Catmull-Rom smoothing of a polyline (keeps end points). */
export function smoothPath(points, samples = 8) {
  if (points.length < 3) return points.map(p => [p[0], p[1]]);
  const out = [];
  const P = i => points[Math.max(0, Math.min(points.length - 1, i))];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    for (let s = 0; s < samples; s++) {
      const t = s / samples, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  const last = points[points.length - 1];
  out.push([last[0], last[1]]);
  return out;
}

/** Path with cumulative lengths for constant-speed travel. */
export function buildPath(points) {
  const lens = [0];
  for (let i = 1; i < points.length; i++) {
    const dx = points[i][0] - points[i - 1][0], dy = points[i][1] - points[i - 1][1];
    lens.push(lens[i - 1] + Math.hypot(dx, dy));
  }
  return { points, lens, length: lens[lens.length - 1] };
}

/** Position + unit direction at distance s along a built path. Safe on empty / single-point paths. */
export function samplePath(path, s) {
  const points = path?.points || [], lens = path?.lens || [];
  if (points.length === 0) return { x: 0, y: 0, dx: 0, dy: -1 };
  if (points.length < 2 || !(path.length > 0)) return { x: points[0][0], y: points[0][1], dx: 0, dy: -1 };
  if (!Number.isFinite(s) || s <= 0) s = 0;
  if (s >= path.length) s = path.length;
  let i = 1;
  while (i < lens.length - 1 && lens[i] < s) i++;
  const a = points[i - 1], b = points[i];
  const seg = lens[i] - lens[i - 1] || 1;
  const t = (s - lens[i - 1]) / seg;
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
  return { x: a[0] + dx * t, y: a[1] + dy * t, dx: dx / d, dy: dy / d };
}

/**
 * Polyline offset sideways by d (positive = left of travel direction in screen coords).
 * Duplicate points are skipped when finding the direction (a zero-length step would give no
 * offset), and corners are mitred, with the miter clamped so sharp corners don't spike.
 */
export function offsetPolyline(points, d, miterLimit = 2.5) {
  const n = points.length, out = [];
  const same = (p, q) => Math.abs(p[0] - q[0]) < 1e-9 && Math.abs(p[1] - q[1]) < 1e-9;
  const dir = (from, step) => {           // unit vector from points[from] to the next distinct point
    for (let j = from + step; j >= 0 && j < n; j += step) {
      if (!same(points[j], points[from])) {
        const dx = (points[j][0] - points[from][0]) * step, dy = (points[j][1] - points[from][1]) * step;
        const L = Math.hypot(dx, dy);
        return [dx / L, dy / L];
      }
    }
    return null;
  };
  for (let i = 0; i < n; i++) {
    const tin = dir(i, -1), tout = dir(i, 1);   // incoming / outgoing direction of travel
    let tx, ty, scale = 1;
    if (tin && tout) {
      tx = tin[0] + tout[0]; ty = tin[1] + tout[1];
      const L = Math.hypot(tx, ty);
      if (L < 1e-6) { tx = tout[0]; ty = tout[1]; }          // full reversal: use the outgoing side
      else {
        tx /= L; ty /= L;
        const cosHalf = tx * tout[0] + ty * tout[1];          // miter length = 1 / cos(half angle)
        scale = Math.min(miterLimit, 1 / Math.max(1e-6, cosHalf));
      }
    } else if (tin || tout) { [tx, ty] = tin || tout; }
    else { out.push([points[i][0], points[i][1]]); continue; }
    out.push([points[i][0] + ty * d * scale, points[i][1] - tx * d * scale]);
  }
  return out;
}

/** Mirror helper for symmetric table layouts. */
export const mirrorX = (cx) => (p) => [2 * cx - p[0], p[1]];

/** Deterministic PRNG so procedural art looks the same every load. */
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
