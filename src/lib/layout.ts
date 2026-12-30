import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationNodeDatum } from "d3-force";
import { area, blob, hull, toPolygon, toSegment, type Point, type Shape } from "./geometry";
import { TOPICS } from "./colors";
import type { Topic, View, ViewNode } from "./types";

export type { Point };

/** Space between a bubble's edge and the people inside it. */
const PAD = 15;
/** Half the width of an arm reaching out to someone. */
const REACH = 8;
/** Longest arm worth drawing. */
const MAX_ARM = 125;
/** Groups shown only through people you know stay compact, so they don't crowd out your own. */
const GUEST_ARM = 135;

export type Arrange = "topic" | "ties";

export interface Outline {
  id: string;
  /** People it is drawn around. */
  members: string[];
  polygon: Point[];
  /** False for groups shown only because the viewer knows people there. */
  own: boolean;
}

export interface Plan {
  points: Map<string, Point>;
  outlines: Outline[];
  /** The group whose color each person wears. */
  home: Map<string, string>;
  /** Groups a person is in with no bubble around them on screen. Drawn as dots on the person. */
  pips: Map<string, string[]>;
}

/** An outline before it is traced, which is the slow part. */
type Draft = Omit<Outline, "polygon"> & { shape: Shape };
const trace = ({ shape, ...o }: Draft): Outline => ({ ...o, polygon: blob(shape, PAD, REACH) });

interface Item extends SimulationNodeDatum {
  id: string;
  r: number;
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const spiral = (i: number, gap: number): Point => {
  const r = gap * Math.sqrt(i + 0.35);
  return { x: Math.cos(i * GOLDEN) * r, y: Math.sin(i * GOLDEN) * r };
};

/** Room each person needs, including their name. */
const room = (n: ViewNode) =>
  n.rel === "known" ? 17 + (n.tie?.score ?? 0) * 4 : n.rel === "waiting" ? 16 : n.rel === "me" ? 22 : 7;
/** How far an outline must stay from someone it does not include. */
const clearance = (n: ViewNode, focus: boolean) => (focus ? 24 : n.rel === "me" ? 20 : n.rel === "known" ? 12 : n.rel === "waiting" ? 9 : 5);

/** Everyone wears one color: the smallest of their groups so far, so every bubble has people of its own. */
export function chooseHomes(view: View, prefer?: Map<string, string>): Map<string, string> {
  const home = new Map<string, string>();
  const count = new Map(view.bubbles.map((b) => [b.id, 0]));
  for (const n of view.nodes) {
    const all = view.bubbles.filter((b) => b.members.includes(n.id));
    if (!all.length) continue;
    // The groups the view is about come before ones that are only passing through.
    const options = all.some((b) => b.own) ? all.filter((b) => b.own) : all;
    const kept = all.find((b) => b.id === prefer?.get(n.id));
    const pick = kept ?? options.reduce((a, b) => (count.get(b.id)! < count.get(a.id)! ? b : a));
    home.set(n.id, pick.id);
    count.set(pick.id, count.get(pick.id)! + 1);
  }
  return home;
}

/** Puts groups that share people next to each other around the ring. */
function ringOrder(view: View, first: number): string[] {
  const ids = view.bubbles.map((b) => b.id);
  const sets = new Map(view.bubbles.map((b) => [b.id, new Set(b.members)]));
  const shared = (a: string, b: string) => [...sets.get(a)!].filter((m) => sets.get(b)!.has(m)).length;
  const left = [...ids.slice(first), ...ids.slice(0, first)];
  const order = left.splice(0, 1);
  while (left.length) {
    const last = order[order.length - 1];
    let best = 0;
    left.forEach((id, i) => {
      if (shared(last, id) > shared(last, left[best])) best = i;
    });
    order.push(...left.splice(best, 1));
  }
  return order;
}

/**
 * Draws each group around its people. A bubble must never appear to contain
 * someone who isn't in the group. So it starts with a compact body, reaches out
 * with arms where there is a clear way through, and leaves anyone it can't reach
 * to be marked with a dot instead.
 */
function wrap(view: View, points: Map<string, Point>, home: Map<string, string>, center?: string) {
  const outlines: Draft[] = [];
  const drawn = new Set<string>();
  const at = (id: string) => points.get(id)!;
  for (const b of view.bubbles) {
    const belongs = new Set(b.members.filter((id) => id !== center));
    const strangers = view.nodes
      .filter((n) => !belongs.has(n.id))
      .map((n) => ({ p: at(n.id), keep: clearance(n, n.id === center) }));
    const people = [...belongs];
    if (!people.length) continue;

    const settled = people.filter((id) => home.get(id) === b.id);
    const start = settled.length ? settled : people;
    const mid = {
      x: start.reduce((s, id) => s + at(id).x, 0) / start.length,
      y: start.reduce((s, id) => s + at(id).y, 0) / start.length,
    };
    const far = (id: string) => Math.hypot(at(id).x - mid.x, at(id).y - mid.y);
    people.sort((x, y) => Number(home.get(y) === b.id) - Number(home.get(x) === b.id) || far(x) - far(y));

    const arm = b.own ? MAX_ARM : GUEST_ARM;
    const near = (id: string, others: string[], d: number) => others.some((o) => Math.sqrt((at(o).x - at(id).x) ** 2 + (at(o).y - at(id).y) ** 2) <= d);
    const shape: Shape = { core: [], arms: [] };
    const body: string[] = [];
    const later: string[] = [];
    let limit = Infinity;
    for (const id of people) {
      const next = hull([...body, id].map(at));
      const guest = body.length > 0 && home.get(id) !== b.id;
      // Sprawling to fit one distant person in would look worse than an arm.
      if (guest && limit === Infinity) limit = area(shape.core) * 1.7 + 1300;
      const fits = !strangers.some((s) => toPolygon(s.p, next) < PAD + s.keep);
      if (fits && (!guest || area(next) <= limit) && (b.own || !body.length || near(id, body, GUEST_ARM))) {
        body.push(id);
        shape.core = next;
      } else later.push(id);
    }
    if (!body.length) continue;
    const reached = [...body];
    for (const id of later) {
      const from = reached
        .map((r) => ({ r, d: Math.hypot(at(r).x - at(id).x, at(r).y - at(id).y) }))
        .filter(({ r, d }) =>
          d < arm &&
          !strangers.some((s) => toSegment(s.p, at(r), at(id)) < REACH + 4 + s.keep || Math.hypot(s.p.x - at(id).x, s.p.y - at(id).y) < PAD + 3 + s.keep),
        )
        .sort((x, y) => x.d - y.d)[0];
      if (!from) continue;
      shape.arms.push([at(from.r), at(id)]);
      reached.push(id);
    }
    // One person on their own is a dot, not a bubble.
    if (!b.own && reached.length < 2) continue;
    for (const id of reached) drawn.add(`${id} ${b.id}`);
    outlines.push({ id: b.id, own: b.own, members: reached, shape });
  }

  const pips = new Map<string, string[]>();
  for (const n of view.nodes) {
    if (n.id === "me") continue;
    const groups = n.groups ?? view.bubbles.filter((b) => b.members.includes(n.id)).map((b) => b.id);
    // On a page about one group, being in it goes without saying.
    const left = groups.filter((g) => !drawn.has(`${n.id} ${g}`) && !(n.id === center && outlines.some((o) => o.id === g)));
    if (left.length) pips.set(n.id, left);
  }
  return { outlines, pips };
}

/**
 * Positions for one view. Same input, same output: the web must not rearrange
 * itself between visits, or people cannot learn where things are. Given where
 * people stood `before`, it keeps them there and only makes room for changes.
 */
export function layout(view: View, aspect = 1.4, prefer?: Map<string, string>, arrange: Arrange = "topic", before?: Map<string, Point>): Plan {
  const [kind, focusId] = view.focus.split(":");
  const narrow = aspect < 1;
  if (kind === "path") {
    // Steps run left to right on a wide screen and top to bottom on a phone.
    const points = view.nodes.map((n, i) => [n.id, narrow ? { x: 0, y: -i * 60 } : { x: i * 110, y: i % 2 ? 14 : -14 }] as const);
    return { points: new Map(points), outlines: [], home: new Map(), pips: new Map() };
  }
  if (kind === "groups") return overview(view, aspect, arrange);
  const home = chooseHomes(view, prefer);
  if (kind === "group") return groupLayout(view, narrow, home);
  return around(view, aspect, home, kind === "person" ? focusId : "me", before);
}

/** You on one side, the group on the other, and the people who link you between. */
function groupLayout(view: View, narrow: boolean, home: Map<string, string>): Plan {
  const at = (x: number, y: number): Point => (narrow ? { x: y, y: -x } : { x, y });
  const members = new Set(view.bubbles[0].members);
  const people = view.nodes.filter((n) => n.rel !== "me");
  const close = people.filter((n) => (n.rel === "known" || n.rel === "waiting") && members.has(n.id));
  const others = people.filter((n) => n.rel === "other");
  const links = people.filter((n) => n.rel === "known" && !members.has(n.id));
  const size = 13 * Math.sqrt(close.length * 3 + others.length) + 20;
  const mine = members.has("me");
  const items: (Item & { tx: number; ty: number })[] = [];
  const put = (n: ViewNode, p: Point, pinned = false) =>
    items.push({ id: n.id, r: room(n), tx: p.x, ty: p.y, ...p, ...(pinned ? { fx: p.x, fy: p.y } : {}) });
  // A member stands at the edge of their own group; anyone else stands apart from it.
  for (const n of view.nodes) if (n.rel === "me") put(n, at(mine ? -size - 34 : -size - 105, 0), true);
  close.forEach((n, i) => put(n, at(-size * (mine ? 0.2 : 0.45) + (i % 2 ? 24 : 0), (i - (close.length - 1) / 2) * 38)));
  others.forEach((n, i) => {
    const s = spiral(i, 16);
    put(n, at(size * 0.42 + s.x, s.y));
  });
  links.forEach((n, i) =>
    put(n, at(-size - (mine ? 20 : 38), (i - (links.length - 1) / 2) * 44 + (mine ? (i % 2 ? 70 : -70) : 4)), true),
  );
  forceSimulation(items)
    .force("x", forceX<(typeof items)[number]>((d) => d.tx).strength(0.14))
    .force("y", forceY<(typeof items)[number]>((d) => d.ty).strength(0.14))
    .force("collide", forceCollide<Item>((d) => d.r).iterations(4))
    .stop()
    .tick(180);
  const points = new Map(items.map((d) => [d.id, { x: d.x!, y: d.y! }]));
  const { outlines, pips } = wrap(view, points, home);
  return { points, home, pips, outlines: outlines.map(trace) };
}

/**
 * One person in the middle with their groups around them. Groups pull their
 * members together and people pull their groups together, so groups with people
 * in common end up side by side and overlap. Several starting arrangements are
 * tried, and the one that shows the most memberships as bubbles wins.
 */
function around(view: View, aspect: number, home: Map<string, string>, center: string, before?: Map<string, Point>): Plan {
  const stretch = Math.min(Math.max(aspect, 0.72), 1.7);
  const known = new Set(view.nodes.filter((n) => n.rel === "known").map((n) => n.id));
  let best: { points: Map<string, Point>; outlines: Draft[]; pips: Map<string, string[]> } | null = null;
  let top = -Infinity;
  const steady = before && view.nodes.filter((n) => before.has(n.id)).length > view.nodes.length * 0.6 ? before : undefined;
  const tries = steady ? 1 : Math.min(Math.max(view.bubbles.length, 1), 5);
  for (let t = 0; t < tries; t++) {
    const order = view.bubbles.length ? ringOrder(view, Math.floor((t * view.bubbles.length) / tries)) : [];
    const points = settle(view, order, home, center, stretch, steady);
    const plan = { points, ...wrap(view, points, home, center) };
    // Memberships shown as bubbles, less a penalty for sitting lopsided around the middle.
    const all = [...points.values()];
    const lean = Math.sqrt(all.reduce((s, p) => s + p.x, 0) ** 2 + all.reduce((s, p) => s + p.y, 0) ** 2) / (all.length || 1);
    const shown = plan.outlines.reduce((s, o) => s + o.members.filter((m) => known.has(m)).length, 0) - lean / 9;
    if (shown > top) {
      top = shown;
      best = plan;
    }
  }
  return { points: best!.points, pips: best!.pips, home, outlines: best!.outlines.map(trace) };
}

function settle(view: View, order: string[], home: Map<string, string>, center: string, stretch: number, before?: Map<string, Point>): Map<string, Point> {
  const sx = Math.max(1, Math.sqrt(stretch) * 1.06);
  const sy = stretch < 1 ? 1 / Math.sqrt(stretch) : 1;
  const was = (id: string) => {
    const p = before?.get(id);
    return p && { x: p.x / sx, y: p.y / sy };
  };
  const focus = center !== "me";
  const known = view.nodes.filter((n) => n.rel === "known" || n.rel === "waiting");
  const others = view.nodes.filter((n) => n.rel === "other" && n.id !== center);
  const R = 78 + 10.5 * Math.sqrt(known.length * 3.2 + others.length * 0.8);
  const hub = (id: string) => `hub ${id}`;
  const weight = new Map(view.bubbles.map((b) => [b.id, b.members.filter((m) => m !== center).length]));
  // The person's own groups share out the circle by size and hold their place on it.
  // Other groups go wherever their people are.
  const owned = new Set(view.bubbles.filter((b) => b.own).map((b) => b.id));
  const ringed = order.filter((g) => owned.has(g));
  const share = (g: string) => 2.2 + Math.sqrt(weight.get(g)!);
  const total = ringed.reduce((s, g) => s + share(g), 0) || 1;
  const angle = new Map<string, number>();
  let turn = Math.PI * 0.75;
  for (const g of ringed) {
    angle.set(g, turn + (share(g) / total) * Math.PI);
    turn += (share(g) / total) * Math.PI * 2;
  }
  if (before)
    // Groups stay on the side of the circle they were already on.
    for (const g of ringed) {
      const spots = view.nodes.filter((n) => home.get(n.id) === g).map((n) => was(n.id)).filter((p) => !!p);
      if (spots.length) angle.set(g, Math.atan2(spots.reduce((s, p) => s + p.y, 0), spots.reduce((s, p) => s + p.x, 0)));
    }
  for (const b of view.bubbles) {
    if (owned.has(b.id)) continue;
    const homes = b.members.map((m) => angle.get(home.get(m) ?? "")).filter((a) => a !== undefined);
    const x = homes.reduce((s, a) => s + Math.cos(a), 0);
    const y = homes.reduce((s, a) => s + Math.sin(a), 0);
    angle.set(b.id, homes.length ? Math.atan2(y, x) : angle.size * GOLDEN);
  }

  const items: Item[] = [];
  const spot = new Map<string, Point>();
  for (const g of order) {
    const a = angle.get(g)!;
    const p = { x: Math.cos(a) * R, y: Math.sin(a) * R };
    spot.set(g, p);
    items.push({ id: hub(g), r: 0, ...p });
  }
  const links: { source: string; target: string; far: number; pull: number }[] = [];
  let loose = 0;
  for (const n of view.nodes) {
    if (n.id === center) {
      items.push({ id: n.id, r: focus ? 34 : 27, x: 0, y: 0, fx: 0, fy: 0 });
      continue;
    }
    if (n.rel === "me") {
      // On someone else's page you are one of their people, off to the side.
      items.push({ id: n.id, r: 18, x: 0, y: -R * 0.72, fx: 0, fy: -R * 0.72 });
      continue;
    }
    const groups = view.bubbles.filter((b) => b.members.includes(n.id));
    const mine = groups.filter((b) => home.get(n.id) === b.id);
    const use = n.rel === "other" ? mine : groups;
    let p: Point;
    if (use.length) {
      p = {
        x: use.reduce((s, b) => s + spot.get(b.id)!.x, 0) / use.length,
        y: use.reduce((s, b) => s + spot.get(b.id)!.y, 0) / use.length,
      };
      for (const b of use)
        links.push({
          source: n.id,
          // The hub gives way, not the person, when the group is only passing through.
          target: hub(b.id),
          far: n.rel === "other" ? 26 : 16 + 4 * Math.sqrt(weight.get(b.id)!),
          pull: (home.get(n.id) === b.id ? 0.5 : 0.26) * (b.own ? 1 : 1.15),
        });
    } else {
      // In no bubble at all: spread through the space close to the middle.
      const a = -Math.PI / 5 + loose++ * GOLDEN;
      p = { x: Math.cos(a) * R * 0.6, y: Math.sin(a) * R * 0.6 };
    }
    const jitter = spiral(items.length % 9, 5);
    items.push({ id: n.id, r: room(n), ...(was(n.id) ?? { x: p.x + jitter.x, y: p.y + jitter.y }) });
  }

  const nodes = new Map(view.nodes.map((n) => [n.id, n]));
  // Hubs drift to a ring; strangers to the outside, strong ties towards the middle.
  const ring = (d: Item) => {
    if (d.id.startsWith("hub ")) return { r: R, k: 0.2 };
    const n = nodes.get(d.id)!;
    if (n.rel === "other") return { r: R * 1.14, k: 0.09 };
    return { r: R * (1 - (n.tie?.score ?? 0.2) * 0.34), k: 0.08 };
  };
  forceSimulation(items)
    .force("link", forceLink<Item, (typeof links)[number]>(links).id((d) => d.id).distance((l) => l.far).strength((l) => l.pull))
    .force("apart", forceManyBody<Item>().strength((d) => (d.id.startsWith("hub ") ? -190 : -7)).distanceMax(R * 1.4))
    .force("ring", (k: number) => {
      for (const d of items) {
        if (d.fx != null) continue;
        const g = d.id.startsWith("hub ") ? d.id.slice(4) : "";
        if (owned.has(g)) {
          d.vx! += (spot.get(g)!.x - d.x!) * 0.9 * k;
          d.vy! += (spot.get(g)!.y - d.y!) * 0.9 * k;
          continue;
        }
        const now = Math.sqrt(d.x! * d.x! + d.y! * d.y!) || 1;
        const want = ring(d);
        const f = ((want.r - now) / now) * want.k * k;
        d.vx! += d.x! * f;
        d.vy! += d.y! * f;
      }
    })
    .force("collide", forceCollide<Item>((d) => d.r).iterations(1))
    .alpha(before ? 0.12 : 1)
    .alphaDecay(0.05)
    .stop()
    .tick(before ? 45 : 105);

  return new Map(items.filter((d) => !d.id.startsWith("hub ")).map((d) => [d.id, { x: d.x! * sx, y: d.y! * sy }]));
}

/* ---- The groups page ---- */

/** Radius of a group's circle, in layout units. */
export const groupRadius = (size: number) => 3 + 1.05 * Math.sqrt(size);

/**
 * All groups at once. "topic" keeps each subject on its own island; "ties" drops
 * the islands, so whatever shares the most people ends up closest together.
 */
function overview(view: View, aspect: number, arrange: Arrange): Plan {
  const wide = Math.min(Math.max(aspect, 0.65), 1.9);
  const by = new Map<Topic, ViewNode[]>();
  for (const n of view.nodes) by.set(n.topic!, [...(by.get(n.topic!) ?? []), n]);
  const topics = TOPICS.filter((t) => by.has(t));
  const gap = 2.6;
  const extent = new Map(
    topics.map((t) => [t, Math.sqrt(by.get(t)!.reduce((s, n) => s + (groupRadius(n.size!) + gap) ** 2, 0) * 1.28) + 8]),
  );

  // First give each topic a place, then fill it.
  const islands: Item[] = topics.map((t, i) => {
    const a = (i / topics.length) * Math.PI * 2 + 0.6;
    return { id: t, r: extent.get(t)! + 13, x: Math.cos(a) * 160 * wide, y: Math.sin(a) * 160 };
  });
  const between = new Map<string, number>();
  const topicOf = new Map(view.nodes.map((n) => [n.id, n.topic!]));
  for (const e of view.edges) {
    const [a, b] = [topicOf.get(e.a), topicOf.get(e.b)];
    if (!a || !b || a === b) continue;
    const key = [a, b].sort().join(" ");
    between.set(key, (between.get(key) ?? 0) + e.lift!);
  }
  const most = Math.max(...between.values(), 1);
  forceSimulation(islands)
    .force("link", forceLink<Item, { source: string; target: string; w: number }>(
        [...between].map(([k, v]) => ({ source: k.split(" ")[0], target: k.split(" ")[1], w: v / most })),
      ).id((d) => d.id).distance(150).strength((l) => l.w * 0.12))
    .force("x", forceX(0).strength(0.09 / wide))
    .force("y", forceY(0).strength(0.09 * Math.min(wide, 1.4)))
    .force("collide", forceCollide<Item>((d) => d.r).iterations(3))
    .stop()
    .tick(200);
  const isle = new Map(islands.map((d) => [d.id as Topic, { x: d.x!, y: d.y! }]));

  const items = topics.flatMap((t) =>
    by.get(t)!
      .slice()
      .sort((a, b) => b.size! - a.size!)
      .map((n, i): Item => {
        const s = spiral(i, extent.get(t)! / Math.sqrt(by.get(t)!.length + 1) * 0.9);
        return { id: n.id, r: groupRadius(n.size!) + gap, x: isle.get(t)!.x + s.x, y: isle.get(t)!.y + s.y };
      }),
  );
  const ids = new Set(items.map((d) => d.id));
  const links = view.edges
    .filter((e) => ids.has(e.a) && ids.has(e.b))
    .map((e) => ({ source: e.a, target: e.b, lift: e.lift!, same: topicOf.get(e.a) === topicOf.get(e.b) }));
  const byTopic = arrange === "topic";
  const sim = forceSimulation(items).force("collide", forceCollide<Item>((d) => d.r).iterations(1));
  const bond = forceLink<Item, (typeof links)[number]>(links).id((d) => d.id).distance(byTopic ? 20 : 26);
  if (byTopic)
    sim
      .force("x", forceX<Item>((d) => isle.get(topicOf.get(d.id)!)!.x).strength(0.16))
      .force("y", forceY<Item>((d) => isle.get(topicOf.get(d.id)!)!.y).strength(0.16))
      // Related groups in different topics lean towards each other's side.
      .force("link", bond.strength((l) => (l.same ? 0.05 : 0.008) * Math.min(l.lift, 8) / 4));
  else
    sim
      .force("x", forceX(0).strength(0.045 / wide))
      .force("y", forceY(0).strength(0.045 * wide))
      .force("apart", forceManyBody().strength(-26).distanceMax(160).theta(1.3))
      .force("link", bond.strength((l) => Math.min(l.lift, 8) / 22));
  // A faster cooldown reaches the same arrangement in fewer steps.
  sim.alphaDecay(byTopic ? 0.075 : 0.05).stop().tick(byTopic ? 75 : 115);

  const points = new Map(items.map((d) => [d.id, { x: d.x!, y: d.y! }]));
  const outlines = byTopic
    ? topics.map((t): Outline => {
        const members = by.get(t)!.map((n) => n.id);
        // Trace the circles themselves, not their centres.
        const rim = by.get(t)!.flatMap((n) => {
          const p = points.get(n.id)!;
          return [0, 1, 2, 3, 4, 5].map((k) => ({
            x: p.x + Math.cos((k * Math.PI) / 3) * groupRadius(n.size!),
            y: p.y + Math.sin((k * Math.PI) / 3) * groupRadius(n.size!),
          }));
        });
        return { id: `topic:${t}`, own: true, members, polygon: blob({ core: hull(rim), arms: [] }, 7, REACH) };
      })
    : [];
  return { points, outlines, home: new Map(), pips: new Map() };
}
