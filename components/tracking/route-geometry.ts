import type { LngLat } from "@/lib/contracts/orders";

/** A polyline with the distance (metres) from its start to each vertex. */
export interface Path {
  points: LngLat[];
  at: number[];
  length: number;
}

const M_PER_DEG = 111_320;

/** Flat-earth metres: exact enough over a delivery round of a few kilometres. */
function toMetres(from: LngLat, to: LngLat): [number, number] {
  return [(to[0] - from[0]) * M_PER_DEG * Math.cos((from[1] * Math.PI) / 180), (to[1] - from[1]) * M_PER_DEG];
}

export function buildPath(points: LngLat[]): Path {
  const at = [0];
  for (let i = 1; i < points.length; i++) at.push(at[i - 1] + Math.hypot(...toMetres(points[i - 1], points[i])));
  return { points, at, length: at[at.length - 1] };
}

/** The point `distance` metres along the path, and the index of the first vertex after it. */
function locate(path: Path, distance: number): { point: LngLat; next: number } {
  const d = Math.min(path.length, Math.max(0, distance));
  let next = 1;
  while (next < path.points.length - 1 && path.at[next] < d) next++;
  const a = path.points[next - 1];
  const b = path.points[next];
  const span = path.at[next] - path.at[next - 1];
  const t = span > 0 ? (d - path.at[next - 1]) / span : 0;
  return { point: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], next };
}

export const pointAt = (path: Path, distance: number) => locate(path, distance).point;

/** The part of the path from its start to `distance`. */
export function pathUntil(path: Path, distance: number): LngLat[] {
  const { point, next } = locate(path, distance);
  return [...path.points.slice(0, next), point];
}

/** The part of the path from `distance` to its end. */
export function pathFrom(path: Path, distance: number): LngLat[] {
  const { point, next } = locate(path, distance);
  return [point, ...path.points.slice(next)];
}

/** Closest spot on the path to `p`: how far along it is, and how far `p` is from it (both in metres). */
export function snapToPath(path: Path, p: LngLat): { along: number; offset: number } {
  let best = { along: 0, offset: Infinity };
  for (let i = 1; i < path.points.length; i++) {
    const a = path.points[i - 1];
    const [bx, by] = toMetres(a, path.points[i]);
    const [px, py] = toMetres(a, p);
    const len2 = bx * bx + by * by;
    const t = len2 > 0 ? Math.min(1, Math.max(0, (px * bx + py * by) / len2)) : 0;
    const offset = Math.hypot(px - bx * t, py - by * t);
    if (offset < best.offset) best = { along: path.at[i - 1] + Math.sqrt(len2) * t, offset };
  }
  return best;
}
