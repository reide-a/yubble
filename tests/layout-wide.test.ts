import { describe, expect, it } from "vitest";
import { applyAction } from "../src/lib/actions";
import { inside } from "../src/lib/geometry";
import { layout } from "../src/lib/layout";
import { applySample, createWorld } from "../src/lib/seed";
import { buildView } from "../src/lib/views";

const w = createWorld();
applySample(w);
const people = [...w.people.keys()].map((p) => `person:${p}`);
// Every group the class is in; the hundreds of others here have nobody to draw.
const groups = [...new Set(w.affiliations.map((a) => a.group))].map((g) => `group:${g}`);

describe.each([["wide", 1.6]])("on a %s screen", (_name, aspect) => {
  const plans = ["me", ...people, ...groups].map((f) => {
    const view = buildView(w, f);
    return { f, view, plan: layout(view, aspect) };
  });

  it("no bubble ever contains someone who is not in that group", () => {
    for (const { f, view, plan } of plans)
      for (const o of plan.outlines) {
        const real = new Set(view.bubbles.find((b) => b.id === o.id)!.members);
        for (const n of view.nodes)
          if (inside(plan.points.get(n.id)!, o.polygon)) expect(real.has(n.id), `${f}: ${n.id} in ${o.id}`).toBe(true);
      }
  });

  it("everyone a bubble claims is really inside it", () => {
    for (const { f, plan } of plans)
      for (const o of plan.outlines)
        for (const m of o.members) expect(inside(plan.points.get(m)!, o.polygon), `${f}: ${m} in ${o.id}`).toBe(true);
  });

  it("every group of someone I know is shown, by a bubble or by a dot", () => {
    for (const { f, view, plan } of plans)
      for (const n of view.nodes) {
        if (n.rel !== "known" || f === `person:${n.id}`) continue;
        for (const g of n.groups!) {
          const bubble = plan.outlines.find((o) => o.id === g)?.members.includes(n.id);
          expect(bubble || !!plan.pips.get(n.id)?.includes(g), `${f}: ${n.id} in ${g}`).toBe(true);
        }
      }
  });

  it("places people the same way every time", () => {
    const view = buildView(w, "me");
    expect([...layout(view, aspect).points]).toEqual([...layout(view, aspect).points]);
  });

  it("barely moves anyone when one person is added", () => {
    const first = plans[0].plan;
    const w2 = createWorld();
    applySample(w2);
    applyAction(w2, { type: "claim", person: "p85", level: "friend" });
    const after = layout(buildView(w2, "me"), aspect, undefined, "topic", first.points);
    expect(after.points.has("p85")).toBe(true);
    const moved = [...first.points]
      .map(([id, p]) => Math.hypot(after.points.get(id)!.x - p.x, after.points.get(id)!.y - p.y))
      .sort((a, b) => a - b);
    console.log(`adding one person: typical move ${moved[Math.floor(moved.length / 2)].toFixed(1)}, largest ${moved[moved.length - 1].toFixed(1)}`);
    expect(moved[Math.floor(moved.length / 2)]).toBeLessThan(15);
    expect(moved[moved.length - 1]).toBeLessThan(80);
  });

  it("overlaps bubbles wherever people are in both", () => {
    const { view, plan } = plans[0];
    let shown = 0;
    let all = 0;
    for (const n of view.nodes) {
      if (n.rel !== "known") continue;
      const mine = view.bubbles.filter((b) => b.members.includes(n.id));
      all += mine.length;
      shown += mine.filter((b) => plan.outlines.find((o) => o.id === b.id)?.members.includes(n.id)).length;
    }
    console.log(`${_name}: ${shown} of ${all} memberships drawn as bubbles, ${plan.outlines.length} bubbles`);
    expect(shown / all).toBeGreaterThan(0.6);
  });
});

