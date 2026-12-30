export type Point = { x: number; y: number };

/** Much faster than Math.hypot, and this runs hundreds of thousands of times. */
const length = (x: number, y: number) => Math.sqrt(x * x + y * y);

export function hull(points: Point[]): Point[] {
  const p = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (list: Point[]) => {
    const out: Point[] = [];
    for (const q of list) {
      while (out.length > 1 && cross(out[out.length - 2], out[out.length - 1], q) <= 0) out.pop();
      out.push(q);
    }
    return out.slice(0, -1);
  };
  return [...half(p), ...half(p.reverse())];
}

export function inside(p: Point, polygon: Point[]): boolean {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [a, b] = [polygon[i], polygon[j]];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

export function toSegment(p: Point, a: Point, b: Point): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const len = dx * dx + dy * dy;
  const t = len ? Math.min(Math.max(((p.x - a.x) * dx + (p.y - a.y) * dy) / len, 0), 1) : 0;
  return length(p.x - a.x - dx * t, p.y - a.y - dy * t);
}

/** Distance to a filled polygon: zero anywhere inside it. */
export function toPolygon(p: Point, polygon: Point[]): number {
  if (polygon.length > 2 && inside(p, polygon)) return 0;
  let best = Infinity;
  polygon.forEach((a, i) => {
    best = Math.min(best, toSegment(p, a, polygon[(i + 1) % polygon.length]));
  });
  return best;
}

export function area(polygon: Point[]): number {
  return Math.abs(polygon.reduce((s, p, i) => {
    const q = polygon[(i + 1) % polygon.length];
    return s + p.x * q.y - q.x * p.y;
  }, 0)) / 2;
}

export interface Shape {
  /** The body: an outline around most of the members. */
  core: Point[];
  /** Arms reaching out to members further away. */
  arms: [Point, Point][];
}

const BLEND = 12;
const softMin = (a: number, b: number) => {
  const h = Math.max(BLEND - Math.abs(a - b), 0) / BLEND;
  return Math.min(a, b) - (h * h * BLEND) / 4;
};

/**
 * Traces a soft outline `pad` away from the body and `reach` away from each arm,
 * blended where they meet, so a bubble can stretch towards someone without
 * swallowing everyone in between.
 */
export function blob({ core, arms }: Shape, pad: number, reach: number): Point[] {
  const field = (p: Point) => {
    let d = toPolygon(p, core) - pad;
    for (const [a, b] of arms) {
      d = softMin(d, toSegment(p, a, b) - reach);
      // A little more room around the person at the end of the arm.
      d = softMin(d, length(p.x - b.x, p.y - b.y) - pad);
    }
    return d;
  };
  const all = [...core, ...arms.flat()];
  const margin = pad + 8;
  const x0 = Math.min(...all.map((p) => p.x)) - margin;
  const y0 = Math.min(...all.map((p) => p.y)) - margin;
  const w = Math.max(...all.map((p) => p.x)) + margin - x0;
  const h = Math.max(...all.map((p) => p.y)) + margin - y0;
  const step = Math.max(4.5, Math.max(w, h) / 48);
  const [nx, ny] = [Math.ceil(w / step), Math.ceil(h / step)];
  const value: number[][] = [];
  for (let j = 0; j <= ny; j++) {
    value.push([]);
    for (let i = 0; i <= nx; i++) value[j].push(field({ x: x0 + i * step, y: y0 + j * step }));
  }

  // Marching squares: each crossed cell contributes a piece of the outline.
  const next = new Map<string, string>();
  const place = new Map<string, Point>();
  const crossX = (i: number, j: number) => {
    const key = `x${i},${j}`;
    if (!place.has(key)) {
      const t = value[j][i] / (value[j][i] - value[j][i + 1]);
      place.set(key, { x: x0 + (i + t) * step, y: y0 + j * step });
    }
    return key;
  };
  const crossY = (i: number, j: number) => {
    const key = `y${i},${j}`;
    if (!place.has(key)) {
      const t = value[j][i] / (value[j][i] - value[j + 1][i]);
      place.set(key, { x: x0 + i * step, y: y0 + (j + t) * step });
    }
    return key;
  };
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const code =
        (value[j][i] < 0 ? 1 : 0) | (value[j][i + 1] < 0 ? 2 : 0) | (value[j + 1][i + 1] < 0 ? 4 : 0) | (value[j + 1][i] < 0 ? 8 : 0);
      if (code === 0 || code === 15) continue;
      const [t, r, b, l] = [() => crossX(i, j), () => crossY(i + 1, j), () => crossX(i, j + 1), () => crossY(i, j)];
      const link = (from: () => string, to: () => string) => next.set(from(), to());
      // Always keeps the inside on the same hand, so the pieces chain together.
      if (code === 1) link(l, t);
      else if (code === 2) link(t, r);
      else if (code === 3) link(l, r);
      else if (code === 4) link(r, b);
      else if (code === 5) (link(l, t), link(r, b));
      else if (code === 6) link(t, b);
      else if (code === 7) link(l, b);
      else if (code === 8) link(b, l);
      else if (code === 9) link(b, t);
      else if (code === 10) (link(t, r), link(b, l));
      else if (code === 11) link(b, r);
      else if (code === 12) link(r, l);
      else if (code === 13) link(r, t);
      else if (code === 14) link(t, l);
    }

  let best: Point[] = [];
  const seen = new Set<string>();
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const loop: Point[] = [];
    for (let k: string | undefined = start; k && !seen.has(k); k = next.get(k)) {
      seen.add(k);
      loop.push(place.get(k)!);
    }
    if (loop.length > best.length) best = loop;
  }
  return best;
}
