import { CATALOG, random } from "./campus";
import type { Affiliation, Group, Level, Person } from "./types";

/**
 * Every person here is invented. Surnames are assembled from made-up parts so
 * that nobody at a real university is described by this data.
 */

export const ME = "me";

export interface World {
  people: Map<string, Person>;
  groups: Map<string, Group>;
  affiliations: Affiliation[];
  /** "from>to" -> how `from` knows `to`. Private to `from`. */
  claims: Map<string, Level>;
  /** "from>to": `from` says they live together. Private to `from`, like the rating. */
  roommates: Set<string>;
  /** "blocker>blocked" */
  blocks: Set<string>;
  /** People who opted out. Kept so that a later import cannot restore them. */
  suppressed: Set<string>;
  onboarded: boolean;
}

const FIRST = [
  "Amara", "Ben", "Chiara", "Dev", "Elena", "Farid", "Grace", "Hugo", "Imani", "Jonah",
  "Keiko", "Liam", "Mina", "Noor", "Oscar", "Priya", "Quinn", "Rosa", "Sami", "Tessa",
  "Uma", "Victor", "Wren", "Ximena", "Yusuf", "Zoe", "Anders", "Bea", "Caleb", "Daria",
  "Emeka", "Flora", "Gus", "Hana", "Ivo", "June", "Kofi", "Leila", "Marco", "Nadia",
];
const HEAD = ["Ald", "Bram", "Cor", "Dun", "Esk", "Fen", "Gar", "Hol", "Isk", "Jor", "Kel", "Lor"];
const TAIL = ["mere", "wick", "ovar", "tani", "esco", "holt", "anova", "dell", "iro", "quist"];

const VARSITY = new Set(["g-crew", "g-sail", "g-fence", "g-squash", "g-track"]);
const LEVELS: Level[] = ["close", "friend", "friend", "acquaintance"];

const EXTRA = CATALOG.filter((g) => g.type === "club" && !g.core && !g.sensitive).map((g) => g.id);
const MAJORS = CATALOG.filter((g) => g.type === "major").slice(0, 8).map((g) => g.id);

export const claimKey = (from: string, to: string) => `${from}>${to}`;

export function createWorld(): World {
  const rnd = random(2030);
  const more = random(99);
  const people = new Map<string, Person>();
  const groups = new Map<string, Group>();
  const affiliations: Affiliation[] = [];
  const claims = new Map<string, Level>();

  for (const { id, name, type, topic, blurb, sensitive } of CATALOG) groups.set(id, { id, name, type, topic, blurb, sensitive });

  people.set(ME, {
    id: ME,
    name: "You",
    year: "2030",
    college: "Saybrook",
    joined: true,
    settings: { connections: "mutual", paths: false, listed: true },
  });

  const teams = CATALOG.filter((g) => g.core && g.type === "team").map((g) => g.id);
  const clubs = CATALOG.filter((g) => g.core && g.type === "club").map((g) => g.id);
  const memberships = new Map<string, string[]>();

  for (let i = 0; i < 119; i++) {
    const id = `p${i + 1}`;
    const joined = rnd() < 0.62;
    const connections = rnd() < 0.85 ? "mutual" : "only-me";
    people.set(id, {
      id,
      name: `${FIRST[(i * 7) % FIRST.length]} ${HEAD[i % HEAD.length]}${TAIL[Math.floor(i / HEAD.length)]}`,
      year: "2030",
      college: "Saybrook",
      joined,
      settings: { connections, paths: joined && rnd() < 0.65, listed: rnd() < 0.95 },
    });

    const mine: string[] = [];
    const add = (group: string, source: "self" | "roster") => {
      if (mine.includes(group)) return;
      mine.push(group);
      const visibility = groups.get(group)!.sensitive && rnd() < 0.75 ? "only-me" : "everyone";
      affiliations.push({ person: id, group, source, visibility });
    };

    if (rnd() < 0.3) {
      const team = teams[Math.floor(rnd() * teams.length)];
      if (VARSITY.has(team)) add(team, "roster");
      else if (joined) add(team, "self");
    }
    // Everything except a public roster is known only once someone joins.
    if (joined) {
      add(`g-fc${(i % 6) + 1}`, "self");
      const n = 1 + Math.floor(rnd() * 3);
      for (let k = 0; k < n; k++) add(clubs[Math.floor(rnd() * clubs.length)], "self");
      if (more() < 0.3) add(MAJORS[Math.floor(more() * MAJORS.length)], "self");
      if (more() < 0.45) add(EXTRA[Math.floor(more() * EXTRA.length)], "self");
    }
    memberships.set(id, mine);
  }

  const joinedIds = [...people.values()].filter((p) => p.joined && p.id !== ME).map((p) => p.id);
  for (let i = 0; i < joinedIds.length; i++)
    for (let j = i + 1; j < joinedIds.length; j++) {
      const [a, b] = [joinedIds[i], joinedIds[j]];
      let p = 0.015;
      for (const g of memberships.get(a)!)
        if (memberships.get(b)!.includes(g)) p += groups.get(g)!.type === "major" ? 0.05 : groups.get(g)!.type === "club" ? 0.2 : 0.38;
      if (rnd() < p) {
        claims.set(claimKey(a, b), LEVELS[Math.floor(rnd() * LEVELS.length)]);
        claims.set(claimKey(b, a), LEVELS[Math.floor(rnd() * LEVELS.length)]);
      }
    }

  return { people, groups, affiliations, claims, roommates: new Set(), blocks: new Set(), suppressed: new Set(), onboarded: false };
}

/** Fills in an already-active student so testers can skip onboarding. */
export function applySample(world: World) {
  const rnd = random(7);
  const mine = ["g-crew", "g-fc3", "g-quantum", "g-orch", "g-outdoor", "g-paper"];
  world.affiliations = world.affiliations.filter((a) => a.person !== ME);
  for (const group of mine)
    world.affiliations.push({
      person: ME,
      group,
      source: group === "g-crew" ? "roster" : "self",
      visibility: "everyone",
    });

  const shared = new Set(
    world.affiliations.filter((a) => a.person !== ME && mine.includes(a.group)).map((a) => a.person),
  );
  let requests = 0;
  for (const p of world.people.values()) {
    if (p.id === ME || !p.joined || !p.settings.listed) continue;
    const roll = rnd();
    if (roll < (shared.has(p.id) ? 0.5 : 0.08)) {
      world.claims.set(claimKey(ME, p.id), LEVELS[Math.floor(rnd() * LEVELS.length)]);
      world.claims.set(claimKey(p.id, ME), LEVELS[Math.floor(rnd() * LEVELS.length)]);
    } else if (shared.has(p.id) && requests < 2) {
      requests++;
      world.claims.set(claimKey(p.id, ME), "friend");
    }
  }
  const close = [...world.people.keys()].filter((id) => world.claims.get(claimKey(ME, id)) === "close");
  for (const id of close.slice(0, 2)) world.roommates.add(claimKey(ME, id));
  world.people.get(ME)!.settings = { connections: "mutual", paths: true, listed: true };
  world.onboarded = true;
}
