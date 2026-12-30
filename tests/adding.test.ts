import { beforeEach, describe, expect, it } from "vitest";
import { applyAction } from "../src/lib/actions";
import { CAMPUS, CATALOG, MIN_SHARED } from "../src/lib/campus";
import { connected } from "../src/lib/policy";
import { ME, applySample, claimKey, createWorld, type World } from "../src/lib/seed";
import { buildView } from "../src/lib/views";

let w: World;
beforeEach(() => {
  w = createWorld();
  applySample(w);
});
const me = () => buildView(w, "me");

describe("my web", () => {
  it("shows everyone I add, whether or not they have answered", () => {
    for (const id of w.people.keys()) {
      if (id === ME || w.claims.has(claimKey(ME, id)) || !w.people.get(id)!.settings.listed) continue;
      applyAction(w, { type: "claim", person: id, level: "friend" });
      const view = me();
      const yes = connected(w, ME, id);
      expect(view.nodes.find((n) => n.id === id)?.rel, id).toBe(yes ? "known" : "waiting");
      expect(view.edges.find((e) => (e.a === ME && e.b === id) || (e.a === id && e.b === ME))?.kind).toBe(yes ? "social" : "waiting");
    }
  });

  it("links me faintly to everyone in my groups, without calling it a connection", () => {
    const view = me();
    const inMine = new Set(view.bubbles.filter((b) => b.own).flatMap((b) => b.members));
    for (const n of view.nodes) {
      if (n.rel !== "other") continue;
      expect(inMine.has(n.id)).toBe(true);
      expect(view.edges.filter((e) => e.a === n.id || e.b === n.id).map((e) => e.kind)).toEqual(["shared"]);
      expect(connected(w, ME, n.id)).toBe(false);
    }
  });

  it("shows a group I'm not in only through two or more people I know there", () => {
    const view = me();
    const mine = new Set(w.affiliations.filter((a) => a.person === ME).map((a) => a.group));
    const theirs = view.bubbles.filter((b) => !b.own);
    expect(theirs.length).toBeGreaterThan(0);
    for (const b of theirs) {
      expect(mine.has(b.id)).toBe(false);
      expect(b.members.length).toBeGreaterThanOrEqual(2);
      for (const m of b.members) expect(connected(w, ME, m)).toBe(true);
    }
    expect(view.bubbles.filter((b) => b.own).map((b) => b.id).sort()).toEqual([...mine].sort());
  });

  it("names every visible group of the people I know, so a lone member still gets a dot", () => {
    for (const n of me().nodes)
      if (n.rel === "known")
        expect([...n.groups!].sort()).toEqual(
          w.affiliations.filter((a) => a.person === n.id && a.visibility === "everyone").map((a) => a.group).sort(),
        );
  });
});

describe("campus-wide group totals", () => {
  it("have unique ids", () => {
    expect(new Set(CATALOG.map((g) => g.id)).size).toBe(CATALOG.length);
    expect(CATALOG.length).toBeGreaterThan(200);
  });

  it("leave out sensitive groups and are too coarse to single anyone out", () => {
    for (const r of CAMPUS.relations) for (const id of [r.a, r.b]) expect(w.groups.get(id)!.sensitive).toBe(false);
    for (const n of CAMPUS.sizes.values()) expect(n >= 10 && n % 5 === 0).toBe(true);
    expect(MIN_SHARED).toBeGreaterThanOrEqual(5);
  });

  it("find real relationships, such as rowing and economics, and no false ones", () => {
    const lift = (a: string, b: string) =>
      CAMPUS.relations.find((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a))?.lift ?? 0;
    expect(lift("g-crew", "m-economics")).toBeGreaterThan(1.5);
    expect(lift("g-quantum", "m-physics")).toBeGreaterThan(1.5);
    expect(lift("g-crew", "m-art")).toBe(0);
  });
});
