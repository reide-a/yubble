import { NextResponse } from "next/server";
import { applyAction } from "@/lib/actions";
import { openSession } from "@/lib/session";
import type { Action, ApiResponse } from "@/lib/types";
import { buildMe, buildView } from "@/lib/views";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { focus?: unknown; action?: Action } | null;
  if (!body || typeof body.focus !== "string") return NextResponse.json({ error: "Bad request" }, { status: 400 });

  const session = await openSession();
  let world = session.world;
  if (body.action && typeof body.action === "object") {
    world = applyAction(world, body.action);
    session.save(world);
  }
  const response: ApiResponse = { view: buildView(world, body.focus), me: buildMe(world) };
  return NextResponse.json(response, { headers: { "Cache-Control": "no-store" } });
}
