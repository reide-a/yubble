import { NextResponse } from "next/server";
import { openSession } from "@/lib/session";
import { search } from "@/lib/views";

/** POST, so that names people search for stay out of URLs and server logs. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { query?: unknown } | null;
  if (!body || typeof body.query !== "string") return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const { world } = await openSession();
  return NextResponse.json(search(world, body.query), { headers: { "Cache-Control": "no-store" } });
}
