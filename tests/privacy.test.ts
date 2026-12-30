import { beforeEach, describe, expect, it } from "vitest";
import { applyAction } from "../src/lib/actions";
import { connected, findPath } from "../src/lib/policy";
import { ME, claimKey, createWorld, applySample, type World } from "../src/lib/seed";
import type { Level, Settings } from "../src/lib/types";
import { buildMe, buildView, search } from "../src/lib/views";

const OPEN: Settings = { connections: "mutual", paths: true, listed: true };

/** A tiny world: me - a - b - c, with a and d both knowing me and each other. */
function tiny(): World {
  const w = createWorld();
  w.people = new Map([...w.people].filter(([id]) => id === ME));
  w.affiliations = [];
  w.claims.clear();
  for (const id of ["a", "b", "c", "d"])
    w.people.set(id, { id, name: `Name-${id}`, year: "2030", college: "X", joined: true, settings: { ...OPEN } });
  w.people.get(ME)!.settings = { ...OPEN };
  link(w, ME, "a");
  link(w, "a", "b");
  link(w, "b", "c");
  link(w, ME, "d");
  link(w, "a", "d");
  return w;
}
function link(w: World, a: string, b: string, la: Level = "close", lb: Level = "acquaintance") {
  w.claims.set(claimKey(a, b), la);
  w.claims.set(claimKey(b, a), lb);
}
const everything = (w: World) =>
  JSON.stringify([
    buildMe(w),
    ...["me", "groups", ...[...w.people.keys()].flatMap((p) => [`person:${p}`, `path:${p}`]), ...[...w.groups.keys()].map((g) => `group:${g}`)].map(
      (f) => buildView(w, f),
    ),
    search(w, "Name"),
  ]);
const hasEdge = (w: World, focus: string, a: string, b: string) =>
  buildView(w, focus).edges.some((e) => e.kind === "social" && ((e.a === a && e.b === b) || (e.a === b && e.b === a)));

let w: World;
beforeEach(() => {
  w = tiny();
});

describe("connections", () => {
  it("need both people to confirm", () => {
    w.claims.delete(claimKey("a", ME));
    expect(connected(w, ME, "a")).toBe(false);
    expect(hasEdge(w, "me", ME, "a")).toBe(false);
  });

  it("between two mutual friends are visible, others are not", () => {
    expect(hasEdge(w, "me", "a", "d")).toBe(true);
    expect(hasEdge(w, "person:a", "a", "b")).toBe(false);
  });

  it("use the stricter of the two people's settings", () => {
    w.people.get("d")!.settings.connections = "only-me";
    expect(hasEdge(w, "me", "a", "d")).toBe(false);
    expect(hasEdge(w, "person:a", "a", "d")).toBe(false);
  });

  it("never reveal how the other person rated you or anyone else", () => {
    const own = buildView(w, "me").edges.find((e) => e.a === ME && e.b === "a")!;
    expect(own.level).toBe("close");
    for (const focus of ["me", "person:a", "path:c"])
      for (const e of buildView(w, focus).edges)
        if (e.a !== ME && e.b !== ME) expect(e.level).toBeUndefined();
    expect(everything(w)).not.toContain("acquaintance");
  });

  it("ask without disclosing the rating", () => {
    w.claims.delete(claimKey(ME, "a"));
    expect(buildMe(w).requests).toEqual([{ id: "a", name: "Name-a" }]);
  });
});

describe("paths", () => {
  it("follow people who all opted in", () => {
    expect(findPath(w, "c")).toEqual([ME, "a", "b", "c"]);
  });

  it("disappear when any single person has not opted in", () => {
    for (const id of ["a", "b", "c", ME]) {
      const t = tiny();
      t.people.get(id)!.settings.paths = false;
      expect(findPath(t, "c"), id).toBeNull();
    }
  });

  it("give the same answer for a hidden path as for no path", () => {
    const hidden = tiny();
    hidden.people.get("b")!.settings.paths = false;
    const none = tiny();
    none.claims.delete(claimKey("a", "b"));
    none.claims.delete(claimKey("b", "a"));
    expect(buildView(hidden, "path:c")).toEqual(buildView(none, "path:c"));
  });

  it("stop at four steps", () => {
    for (const id of ["e", "f"]) w.people.set(id, { ...w.people.get("a")!, id, name: id, settings: { ...OPEN } });
    link(w, "c", "e");
    link(w, "e", "f");
    expect(findPath(w, "e")).toHaveLength(5);
    expect(findPath(w, "f")).toBeNull();
  });
});

describe("people who should not be found", () => {
  const gone = (t: World, id: string) => {
    expect(everything(t)).not.toContain(`Name-${id}`);
    expect(buildView(t, `person:${id}`).panel).toEqual({ kind: "missing" });
    expect(findPath(t, id)).toBeNull();
  };

  it("someone who blocked me vanishes, and paths do not run through them", () => {
    w.blocks.add(claimKey("a", ME));
    gone(w, "a");
    expect(findPath(w, "b")).toBeNull();
  });

  it("someone who opted out vanishes", () => {
    applyAction(w, { type: "opt-out", person: "b" });
    gone(w, "b");
  });

  it("an unlisted stranger is hidden but an unlisted friend is not", () => {
    w.people.get("c")!.settings.listed = false;
    gone(w, "c");
    w.people.get("a")!.settings.listed = false;
    expect(everything(w)).toContain("Name-a");
  });

  it("someone I blocked appears only in my own block list", () => {
    applyAction(w, { type: "block", person: "a" });
    expect(buildMe(w).blocked).toEqual([{ id: "a", name: "Name-a" }]);
    expect(buildView(w, "person:a").panel).toEqual({ kind: "missing" });
    applyAction(w, { type: "unblock", person: "a" });
    expect(connected(w, ME, "a")).toBe(false);
  });
});

describe("groups", () => {
  it("never show a private membership", () => {
    w.affiliations.push({ person: "c", group: "g-faith", source: "self", visibility: "only-me" });
    applyAction(w, { type: "join", group: "g-faith" });
    for (const f of ["me", "person:c", "group:g-faith"])
      for (const b of buildView(w, f).bubbles) expect(b.members).not.toContain("c");
    expect(buildView(w, "groups").nodes.find((n) => n.id === "g-faith")!.knows).toBe(0);
    const panel = buildView(w, "group:g-faith").panel;
    expect(panel.kind === "group" && [...panel.known, ...panel.through, ...panel.others]).toEqual([]);
  });

  it("make sensitive groups private when I join", () => {
    applyAction(w, { type: "join", group: "g-faith" });
    applyAction(w, { type: "join", group: "g-crew" });
    expect(buildMe(w).groups.map((g) => g.visibility)).toEqual(["only-me", "everyone"]);
  });
});

describe("tie strength", () => {
  const tieTo = (t: World, id: string) => buildView(t, "me").nodes.find((n) => n.id === id)!.tie;
  const share = (t: World, group: string, visibility: "everyone" | "only-me" = "everyone") => {
    applyAction(t, { type: "join", group });
    t.affiliations.push({ person: "a", group, source: "self", visibility });
  };

  it("ranks a roommate or teammate above someone in the same club", () => {
    const base = tieTo(tiny(), "a")!.score;
    const [club, team, room] = [tiny(), tiny(), tiny()];
    share(club, "g-film");
    share(team, "g-crew");
    applyAction(room, { type: "roommate", person: "a", value: true });
    expect(tieTo(club, "a")!.score).toBeGreaterThan(base);
    expect(tieTo(team, "a")!.score).toBeGreaterThan(tieTo(club, "a")!.score);
    expect(tieTo(room, "a")!.score).toBeGreaterThan(tieTo(club, "a")!.score);
  });

  it("counts a small club for more than a large one", () => {
    const [few, many] = [tiny(), tiny()];
    share(few, "g-film");
    share(many, "g-film");
    for (let i = 0; i < 40; i++) {
      many.people.set(`x${i}`, { ...many.people.get("b")!, id: `x${i}`, name: `x${i}` });
      many.affiliations.push({ person: `x${i}`, group: "g-film", source: "self", visibility: "everyone" });
    }
    expect(tieTo(few, "a")!.score).toBeGreaterThan(tieTo(many, "a")!.score);
  });

  it("is not affected by a membership or friendship I cannot see", () => {
    const hidden = tiny();
    share(hidden, "g-film", "only-me");
    hidden.people.get("d")!.settings.connections = "only-me";
    const without = tiny();
    applyAction(without, { type: "join", group: "g-film" });
    without.claims.delete(claimKey("a", "d"));
    expect(tieTo(hidden, "a")).toEqual(tieTo(without, "a"));
  });

  it("exists only for my own connections, and ignores what they said about me", () => {
    for (const f of ["me", "person:a", "path:c", "group:g-film"])
      for (const n of buildView(w, f).nodes) if (!connected(w, ME, n.id)) expect(n.tie).toBeUndefined();
    const before = tieTo(w, "a");
    w.claims.set(claimKey("a", ME), "close");
    w.roommates.add(claimKey("a", ME));
    expect(tieTo(w, "a")).toEqual(before);
  });
});

describe("the generated world", () => {
  const full = createWorld();

  it("has 120 invented people with unique names", () => {
    expect(full.people.size).toBe(120);
    expect(new Set([...full.people.values()].map((p) => p.name)).size).toBe(120);
  });

  it("knows only public rosters about people who have not joined", () => {
    for (const a of full.affiliations) if (!full.people.get(a.person)!.joined) expect(a.source).toBe("roster");
    for (const key of full.claims.keys())
      for (const id of key.split(">")) expect(full.people.get(id)!.joined).toBe(true);
  });

  it("never imports a sensitive group", () => {
    for (const a of full.affiliations) if (full.groups.get(a.group)!.sensitive) expect(a.source).toBe("self");
  });

  it("sends only permitted connections in every view of the sample profile", () => {
    const s = createWorld();
    applySample(s);
    expect(buildMe(s).connections.length).toBeGreaterThan(5);
    expect(buildMe(s).requests.length).toBe(2);
    const focuses = ["me", ...[...s.people.keys()].map((p) => `person:${p}`), ...[...s.groups.keys()].map((g) => `group:${g}`)];
    for (const f of focuses)
      for (const e of buildView(s, f).edges) {
        if (e.kind !== "social" || e.a === ME || e.b === ME) continue;
        const [a, b] = [s.people.get(e.a)!.settings, s.people.get(e.b)!.settings];
        expect([a.connections, b.connections]).toEqual(["mutual", "mutual"]);
        // Either both are my connections, or it is a step on a path both agreed to.
        expect((connected(s, ME, e.a) && connected(s, ME, e.b)) || (f.startsWith("group") && a.paths && b.paths)).toBe(true);
      }
  });
});

describe("settings", () => {
  it("hiding connections also turns paths off", () => {
    applyAction(w, { type: "settings", settings: { connections: "only-me" } });
    expect(w.people.get(ME)!.settings.paths).toBe(false);
  });
});
