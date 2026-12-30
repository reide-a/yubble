import { cookies } from "next/headers";
import { createWorld, type World } from "./seed";

// Rename the global whenever the shape of World changes, so old sessions are dropped.
/**
 * Prototype storage: each browser gets its own copy of the fictional world, held
 * in memory and lost on restart. The real app replaces this file with a database.
 */
const COOKIE = "yubble_demo";
const MAX_SESSIONS = 200;
const store = ((globalThis as { __yubble3?: Map<string, World> }).__yubble3 ??= new Map());

export async function openSession() {
  const jar = await cookies();
  let id = jar.get(COOKIE)?.value;
  if (!id || !store.has(id)) {
    id = crypto.randomUUID();
    if (store.size >= MAX_SESSIONS) store.delete(store.keys().next().value!);
    store.set(id, createWorld());
    jar.set(COOKIE, id, { httpOnly: true, sameSite: "lax", path: "/" });
  }
  const key = id;
  return { world: store.get(key)!, save: (w: World) => void store.set(key, w) };
}
