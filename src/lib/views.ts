import { CAMPUS } from "./campus";
import { MAX_PATH, canSeeConnection, canSeePerson, connected, findPath, ref, visibleAffiliations } from "./policy";
import { ME, claimKey, type World } from "./seed";
import type { Bubble, GroupRef, Me, Panel, PersonRef, Tie, View, ViewEdge, ViewNode } from "./types";

const MAX_NODES = 300;
/** A group the viewer isn't in gets a bubble once this many of their connections are in it. */
const MIN_CONNECTIONS = 2;
/** Relations sent for each group on the groups page. */
const RELATED_PER_GROUP = 6;

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

type Members = Map<string, Set<string>>;

function membersByGroup(w: World): Members {
  const map: Members = new Map();
  for (const a of visibleAffiliations(w)) {
    if (!map.has(a.group)) map.set(a.group, new Set());
    map.get(a.group)!.add(a.person);
  }
  return map;
}

const knownPeople = (w: World) =>
  [...w.people.keys()].filter((id) => id !== ME && canSeePerson(w, id) && connected(w, ME, id));

/** People the viewer has added who have not confirmed. Only the viewer ever sees these. */
const waitingPeople = (w: World) =>
  [...w.people.keys()].filter(
    (id) => id !== ME && w.claims.has(claimKey(ME, id)) && canSeePerson(w, id) && !connected(w, ME, id),
  );

/** Raw score that counts as the strongest possible tie. */
const FULL_TIE = 9;

/**
 * How strong the viewer's tie to a connection is. Living together or being on a
 * team counts for a lot, a large club or a major for little, and being in the
 * same college for nothing, since that is true of everyone here. Uses only the
 * viewer's own answers and facts already visible to them, so it cannot hint at
 * hidden ones.
 */
function tieTo(w: World, members: Members, known: string[], id: string): Tie {
  const reasons: string[] = [];
  const level = w.claims.get(claimKey(ME, id));
  let raw = level === "close" ? 3 : level === "friend" ? 1.5 : 0.5;
  if (level === "close") reasons.push("Close friend");
  if (w.roommates.has(claimKey(ME, id))) {
    raw += 4;
    reasons.push("You live together");
  }
  for (const [group, people] of members) {
    if (!people.has(ME) || !people.has(id)) continue;
    const g = w.groups.get(group)!;
    if (g.type === "team") {
      raw += 3;
      reasons.push(`${g.name} teammates`);
    } else {
      raw += g.type === "major" ? 0.4 : people.size <= 10 ? 1.5 : people.size <= 25 ? 1 : 0.4;
      reasons.push(`Both in ${g.name}`);
    }
  }
  const mutual = known.filter((m) => m !== id && canSeeConnection(w, m, id)).length;
  if (mutual) {
    raw += Math.min(mutual, 8) * 0.3;
    reasons.push(mutual === 1 ? "1 mutual connection" : `${mutual} mutual connections`);
  }
  const score = Math.min(raw / FULL_TIE, 1);
  return { score, band: score >= 0.6 ? "strong" : score >= 0.33 ? "medium" : "light", reasons };
}

function personNodes(w: World, ids: string[], members: Members, focus?: string): ViewNode[] {
  const list = knownPeople(w);
  const known = new Set(list);
  const waiting = new Set(waitingPeople(w));
  const groupsOf = (id: string) => [...members].filter(([, m]) => m.has(id)).map(([g]) => g);
  return ids.map((id) => {
    const p = w.people.get(id)!;
    return {
      id,
      kind: "person",
      label: p.name,
      rel: id === ME ? "me" : known.has(id) ? "known" : waiting.has(id) ? "waiting" : "other",
      joined: p.joined,
      ...(known.has(id) || waiting.has(id) || id === focus ? { groups: groupsOf(id) } : {}),
      ...(known.has(id) ? { tie: tieTo(w, members, list, id) } : {}),
    };
  });
}

const groupRef = (w: World, id: string): GroupRef => {
  const g = w.groups.get(id)!;
  return { id: g.id, name: g.name, type: g.type, topic: g.topic };
};

/** Outlines for `groups`, listing only members who are on screen and visible. */
function bubbles(w: World, members: Members, groups: string[], shown: string[], own: boolean): Bubble[] {
  return groups.map((g) => ({ ...groupRef(w, g), own, members: shown.filter((id) => members.get(g)?.has(id)) }));
}

function socialEdges(w: World, ids: string[]): ViewEdge[] {
  const edges: ViewEdge[] = [];
  for (let i = 0; i < ids.length; i++)
    for (let j = i + 1; j < ids.length; j++) {
      const [a, b] = [ids[i], ids[j]];
      const other = a === ME ? b : b === ME ? a : null;
      if (canSeeConnection(w, a, b))
        edges.push({ a, b, kind: "social", ...(other ? { level: w.claims.get(claimKey(ME, other)) } : {}) });
      else if (other && w.claims.has(claimKey(ME, other))) edges.push({ a, b, kind: "waiting" });
    }
  return edges;
}

/** A faint line from the viewer to each fellow member they have not said they know. */
function sharedEdges(members: Members, shown: string[], drawn: ViewEdge[]): ViewEdge[] {
  const linked = new Set(drawn.flatMap((e) => (e.a === ME ? [e.b] : e.b === ME ? [e.a] : [])));
  const mine = [...members.values()].filter((m) => m.has(ME));
  return shown
    .filter((id) => id !== ME && !linked.has(id) && mine.some((m) => m.has(id)))
    .map((id) => ({ a: ME, b: id, kind: "shared" }));
}

function meView(w: World): Omit<View, "focus"> {
  const members = membersByGroup(w);
  const known = knownPeople(w);
  const myGroups = [...members].filter(([, m]) => m.has(ME)).map(([g]) => g);
  // Groups I'm not in appear only through the people I know there.
  const theirs = [...members]
    .filter(([g, m]) => !myGroups.includes(g) && known.filter((id) => m.has(id)).length >= MIN_CONNECTIONS)
    .map(([g]) => g);
  const ids = new Set([ME, ...known, ...waitingPeople(w)]);
  for (const g of myGroups) for (const m of members.get(g)!) if (ids.size < MAX_NODES) ids.add(m);
  const people = [...ids];
  const edges = socialEdges(w, people);
  return {
    nodes: personNodes(w, people, members),
    edges: [...edges, ...sharedEdges(members, people, edges)],
    bubbles: [...bubbles(w, members, myGroups, people, true), ...bubbles(w, members, theirs, known, false)],
    panel: { kind: "me" },
  };
}

function groupsView(w: World): Omit<View, "focus"> {
  const members = membersByGroup(w);
  const known = new Set(knownPeople(w));
  const count = new Map<string, number>();
  const edges: ViewEdge[] = [];
  for (const { a, b, lift } of CAMPUS.relations) {
    // Strongest first, until both ends have enough.
    if ((count.get(a) ?? 0) >= RELATED_PER_GROUP && (count.get(b) ?? 0) >= RELATED_PER_GROUP) continue;
    count.set(a, (count.get(a) ?? 0) + 1);
    count.set(b, (count.get(b) ?? 0) + 1);
    edges.push({ a, b, kind: "related", lift });
  }
  return {
    nodes: [...w.groups.values()].map((g) => ({
      id: g.id,
      kind: "group",
      label: g.name,
      topic: g.topic,
      size: CAMPUS.sizes.get(g.id)!,
      knows: [...(members.get(g.id) ?? [])].filter((id) => known.has(id)).length,
    })),
    edges,
    bubbles: [],
    panel: { kind: "groups" },
  };
}

function personView(w: World, id: string): Omit<View, "focus"> {
  const p = w.people.get(id)!;
  const members = membersByGroup(w);
  const known = knownPeople(w);
  const groups = visibleAffiliations(w).filter((a) => a.person === id);
  const mutuals = known.filter((m) => m !== id && canSeeConnection(w, m, id));
  const mine = w.claims.get(claimKey(ME, id));
  const theirs = w.claims.has(claimKey(id, ME));
  // Their groups are drawn around the people you already know in them.
  const inGroups = known.filter((m) => m !== id && groups.some((g) => members.get(g.group)!.has(m)));
  const people = [...new Set([id, ME, ...mutuals, ...inGroups])];
  const nodes = personNodes(w, people, members, id);
  const edges = socialEdges(w, people);
  const panel: Panel = {
    kind: "person",
    id,
    name: p.name,
    year: p.year,
    college: p.college,
    joined: p.joined,
    groups: groups.map((a) => ({ ...groupRef(w, a.group), source: a.source })).sort(byName),
    mutuals: mutuals.map((m) => ref(w, m)).sort(byName),
    relation: connected(w, ME, id) ? "connected" : mine ? "waiting" : theirs ? "asked-you" : "none",
    ...(mine ? { level: mine } : {}),
    ...(nodes[0].tie ? { tie: nodes[0].tie } : {}),
    roommate: w.roommates.has(claimKey(ME, id)),
  };
  const shown = people.filter((x) => x !== id && x !== ME);
  return {
    nodes,
    edges: [...edges, ...sharedEdges(members, [id], edges)],
    bubbles: bubbles(w, members, groups.map((g) => g.group), shown, true).filter((b) => b.members.length > 0),
    panel,
  };
}

function groupView(w: World, id: string): Omit<View, "focus"> {
  const g = w.groups.get(id)!;
  const all = membersByGroup(w);
  const members = [...(all.get(id) ?? [])].slice(0, MAX_NODES);
  const known = members.filter((m) => m !== ME && connected(w, ME, m));
  const rest = members.filter((m) => m !== ME && !connected(w, ME, m));
  const through: (PersonRef & { via: PersonRef })[] = [];
  const others: (PersonRef & { joined: boolean })[] = [];
  for (const m of rest) {
    const path = findPath(w, m, 2);
    if (path?.length === 3) through.push({ ...ref(w, m), via: ref(w, path[1]) });
    else others.push({ ...ref(w, m), joined: w.people.get(m)!.joined });
  }
  // Show the viewer, and anyone outside the group who could introduce them.
  const people = [...new Set([ME, ...members, ...through.map((t) => t.via.id)])];
  const edges = socialEdges(w, people);
  for (const t of through)
    if (!edges.some((e) => (e.a === t.id && e.b === t.via.id) || (e.a === t.via.id && e.b === t.id)))
      edges.push({ a: t.via.id, b: t.id, kind: "social" });
  return {
    nodes: personNodes(w, people, all),
    edges: [...edges, ...sharedEdges(new Map([[id, new Set(members)]]), people, edges)],
    bubbles: bubbles(w, all, [id], people, true),
    panel: {
      ...groupRef(w, id),
      kind: "group",
      blurb: g.blurb,
      sensitive: g.sensitive,
      member: members.includes(ME),
      size: CAMPUS.sizes.get(id)!,
      known: known.map((m) => ref(w, m)).sort(byName),
      through: through.sort(byName),
      others: others.sort(byName),
      related: CAMPUS.relations
        .filter((r) => r.a === id || r.b === id)
        .slice(0, 6)
        .map((r) => ({ ...groupRef(w, r.a === id ? r.b : r.a), lift: r.lift })),
    },
  };
}

function pathView(w: World, id: string): Omit<View, "focus"> {
  const steps = findPath(w, id, MAX_PATH);
  const s = w.people.get(ME)!.settings;
  return {
    nodes: personNodes(w, steps ?? [ME, id], membersByGroup(w)),
    edges: (steps ?? []).slice(1).map((b, i): ViewEdge => ({
      a: steps![i],
      b,
      kind: "social",
      ...(i === 0 ? { level: w.claims.get(claimKey(ME, b)) } : {}),
    })),
    bubbles: [],
    panel: {
      kind: "path",
      target: ref(w, id),
      steps: steps ? steps.map((x) => ref(w, x)) : null,
      needsOptIn: !steps && !(s.paths && s.connections === "mutual"),
    },
  };
}

export function buildView(w: World, focus: string): View {
  const [kind, id = ""] = focus.split(":");
  if (kind === "groups") return { focus, ...groupsView(w) };
  if (kind === "group" && w.groups.has(id)) return { focus, ...groupView(w, id) };
  if ((kind === "person" || kind === "path") && id !== ME) {
    // Hidden, opted-out and nonexistent people all get the same answer.
    if (!canSeePerson(w, id)) return { focus, nodes: [], edges: [], bubbles: [], panel: { kind: "missing" } };
    return { focus, ...(kind === "person" ? personView(w, id) : pathView(w, id)) };
  }
  return { focus: "me", ...meView(w) };
}

export function buildMe(w: World): Me {
  const others = [...w.people.keys()].filter((id) => id !== ME && canSeePerson(w, id));
  const mine = (id: string) => w.claims.get(claimKey(ME, id));
  const affiliations = visibleAffiliations(w);
  const myGroups = affiliations.filter((a) => a.person === ME);

  const shared = new Map<string, string[]>();
  for (const a of affiliations)
    if (a.person !== ME && myGroups.some((g) => g.group === a.group))
      shared.set(a.person, [...(shared.get(a.person) ?? []), w.groups.get(a.group)!.name]);

  return {
    onboarded: w.onboarded,
    settings: w.people.get(ME)!.settings,
    groups: myGroups.map((a) => ({ ...groupRef(w, a.group), source: a.source, visibility: a.visibility })),
    connections: others
      .filter((id) => connected(w, ME, id))
      .map((id) => ({ ...ref(w, id), level: mine(id)! }))
      .sort(byName),
    requests: others.filter((id) => !mine(id) && w.claims.has(claimKey(id, ME))).map((id) => ref(w, id)),
    waiting: others.filter((id) => mine(id) && !connected(w, ME, id)).map((id) => ({ ...ref(w, id), level: mine(id)! })),
    blocked: [...w.blocks].filter((k) => k.startsWith(`${ME}>`)).map((k) => ref(w, k.slice(ME.length + 1))),
    suggestions: others
      .filter((id) => shared.has(id) && !mine(id) && !w.claims.has(claimKey(id, ME)))
      .sort(
        (a, b) =>
          shared.get(b)!.length - shared.get(a)!.length ||
          Number(w.people.get(b)!.joined) - Number(w.people.get(a)!.joined),
      )
      .slice(0, 12)
      .map((id) => ({ ...ref(w, id), shared: shared.get(id)! })),
    allGroups: [...w.groups.values()].map((g) => ({
      ...groupRef(w, g.id),
      blurb: g.blurb,
      sensitive: g.sensitive,
      size: CAMPUS.sizes.get(g.id)!,
    })),
  };
}

export function search(w: World, query: string) {
  const q = query.trim().toLowerCase().slice(0, 60);
  if (!q) return { groups: [], people: [] };
  return {
    groups: [...w.groups.values()].filter((g) => g.name.toLowerCase().includes(q)).slice(0, 5).map((g) => groupRef(w, g.id)),
    people: [...w.people.values()]
      .filter((p) => p.id !== ME && p.name.toLowerCase().includes(q) && canSeePerson(w, p.id))
      .slice(0, 7)
      .map((p) => ref(w, p.id)),
  };
}
