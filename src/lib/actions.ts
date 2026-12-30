import { canSeePerson } from "./policy";
import { ME, applySample, claimKey, createWorld, type World } from "./seed";
import type { Action, Settings } from "./types";

const LEVELS = ["close", "friend", "acquaintance"];

/** Stand-in for a real person answering: most who have joined confirm at once. */
const wouldConfirm = (id: string) => Number(id.slice(1)) % 4 !== 0;

const dropBoth = (w: World, id: string) => {
  w.claims.delete(claimKey(ME, id));
  w.claims.delete(claimKey(id, ME));
  w.roommates.delete(claimKey(ME, id));
};

export function applyAction(w: World, action: Action): World {
  if ("person" in action && action.type !== "unblock" && (action.person === ME || !canSeePerson(w, action.person)))
    return w;

  switch (action.type) {
    case "claim":
      if (!LEVELS.includes(action.level)) return w;
      w.claims.set(claimKey(ME, action.person), action.level);
      if (w.people.get(action.person)!.joined && wouldConfirm(action.person) && !w.claims.has(claimKey(action.person, ME)))
        w.claims.set(claimKey(action.person, ME), "friend");
      return w;
    case "roommate":
      if (!action.value) w.roommates.delete(claimKey(ME, action.person));
      else if (w.claims.has(claimKey(ME, action.person))) w.roommates.add(claimKey(ME, action.person));
      return w;
    case "remove":
      dropBoth(w, action.person);
      return w;
    case "dismiss":
      w.claims.delete(claimKey(action.person, ME));
      return w;
    case "join": {
      const group = w.groups.get(action.group);
      if (!group) return w;
      const existing = w.affiliations.find((a) => a.person === ME && a.group === group.id);
      const visibility = action.visibility === "only-me" || action.visibility === "everyone"
        ? action.visibility
        : (existing?.visibility ?? (group.sensitive ? "only-me" : "everyone"));
      if (existing) existing.visibility = visibility;
      else w.affiliations.push({ person: ME, group: group.id, source: "self", visibility });
      return w;
    }
    case "leave":
      w.affiliations = w.affiliations.filter((a) => a.person !== ME || a.group !== action.group);
      return w;
    case "settings": {
      const next: Settings = { ...w.people.get(ME)!.settings };
      const s = action.settings ?? {};
      if (s.connections === "mutual" || s.connections === "only-me") next.connections = s.connections;
      if (typeof s.paths === "boolean") next.paths = s.paths;
      if (typeof s.listed === "boolean") next.listed = s.listed;
      // Hiding every connection and appearing in paths would contradict each other.
      if (next.connections === "only-me") next.paths = false;
      w.people.get(ME)!.settings = next;
      return w;
    }
    case "block":
      dropBoth(w, action.person);
      w.blocks.add(claimKey(ME, action.person));
      return w;
    case "unblock":
      w.blocks.delete(claimKey(ME, action.person));
      return w;
    case "opt-out":
      dropBoth(w, action.person);
      w.suppressed.add(action.person);
      return w;
    case "finish-onboarding":
      w.onboarded = true;
      return w;
    case "sample": {
      const fresh = createWorld();
      applySample(fresh);
      return fresh;
    }
    case "reset":
      return createWorld();
    default:
      return w;
  }
}
