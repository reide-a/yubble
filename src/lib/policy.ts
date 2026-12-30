import { ME, claimKey, type World } from "./seed";
import type { Affiliation, PersonRef } from "./types";

/**
 * The visibility policy. Every read of the graph goes through this file, so
 * there is one place to check what a viewer is allowed to learn.
 */

export const MAX_PATH = 4;

export function connected(w: World, a: string, b: string): boolean {
  return (
    w.claims.has(claimKey(a, b)) &&
    w.claims.has(claimKey(b, a)) &&
    !!w.people.get(a)?.joined &&
    !!w.people.get(b)?.joined &&
    !w.suppressed.has(a) &&
    !w.suppressed.has(b) &&
    !w.blocks.has(claimKey(a, b)) &&
    !w.blocks.has(claimKey(b, a))
  );
}

export function canSeePerson(w: World, id: string): boolean {
  if (id === ME) return true;
  const p = w.people.get(id);
  if (!p || w.suppressed.has(id)) return false;
  if (w.blocks.has(claimKey(ME, id)) || w.blocks.has(claimKey(id, ME))) return false;
  return p.settings.listed || connected(w, ME, id);
}

/** The viewer's own links, or a link between two mutual friends who both allow it. */
export function canSeeConnection(w: World, a: string, b: string): boolean {
  if (!connected(w, a, b) || !canSeePerson(w, a) || !canSeePerson(w, b)) return false;
  if (a === ME || b === ME) return true;
  return (
    connected(w, ME, a) &&
    connected(w, ME, b) &&
    w.people.get(a)!.settings.connections === "mutual" &&
    w.people.get(b)!.settings.connections === "mutual"
  );
}

export function visibleAffiliations(w: World): Affiliation[] {
  return w.affiliations.filter(
    (a) => canSeePerson(w, a.person) && (a.person === ME || a.visibility === "everyone"),
  );
}

const allowsPaths = (w: World, id: string) => {
  const s = w.people.get(id)!.settings;
  return s.paths && s.connections === "mutual";
};

/**
 * Shortest chain from the viewer to `target`. Everyone on it, including the
 * target, must have opted in. A null result never says why, so it cannot hint
 * that a hidden connection exists.
 */
export function findPath(w: World, target: string, max = MAX_PATH): string[] | null {
  if (!canSeePerson(w, target)) return null;
  if (connected(w, ME, target)) return [ME, target];
  if (!allowsPaths(w, ME) || !allowsPaths(w, target)) return null;

  const eligible = [...w.people.keys()].filter(
    (id) => id !== ME && canSeePerson(w, id) && allowsPaths(w, id),
  );
  const previous = new Map<string, string>([[ME, ""]]);
  let frontier = [ME];
  for (let depth = 0; depth < max && frontier.length; depth++) {
    const next: string[] = [];
    for (const from of frontier)
      for (const to of eligible) {
        if (previous.has(to) || !connected(w, from, to)) continue;
        previous.set(to, from);
        if (to === target) {
          const path = [to];
          while (path[0] !== ME) path.unshift(previous.get(path[0])!);
          return path;
        }
        next.push(to);
      }
    frontier = next;
  }
  return null;
}

export const ref = (w: World, id: string): PersonRef => ({ id, name: w.people.get(id)!.name });
