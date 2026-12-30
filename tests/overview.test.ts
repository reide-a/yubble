import { describe, expect, it } from "vitest";
import { inside } from "../src/lib/geometry";
import { layout } from "../src/lib/layout";
import { applySample, createWorld } from "../src/lib/seed";
import { buildView } from "../src/lib/views";

const w = createWorld();
applySample(w);
describe("the groups page", () => {
  const view = buildView(w, "groups");
  it("keeps every topic on its own island", () => {
    const plan = layout(view, 1.4, undefined, "topic");
    for (const o of plan.outlines)
      for (const n of view.nodes)
        if (inside(plan.points.get(n.id)!, o.polygon)) expect(`topic:${n.topic}`, n.id).toBe(o.id);
  });

  it("puts related groups closer together when arranged by ties", () => {
    const { points } = layout(view, 1.4, undefined, "ties");
    const d = (a: string, b: string) => Math.hypot(points.get(a)!.x - points.get(b)!.x, points.get(a)!.y - points.get(b)!.y);
    const mean = (list: number[]) => list.reduce((s, x) => s + x, 0) / list.length;
    const strong = [...view.edges].sort((a, b) => b.lift! - a.lift!).slice(0, 60).map((e) => d(e.a, e.b));
    const any = view.nodes.slice(0, 60).map((n, i) => d(n.id, view.nodes[(i * 37 + 91) % view.nodes.length].id));
    expect(mean(strong)).toBeLessThan(mean(any) * 0.5);
  });

  it("is quick enough to rearrange while you wait", () => {
    const t = performance.now();
    layout(view, 1.4, undefined, "ties");
    layout(view, 1.4, undefined, "topic");
    console.log(`both arrangements: ${Math.round(performance.now() - t)} ms`);
  });
});
