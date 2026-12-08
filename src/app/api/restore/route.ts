import { NextResponse } from "next/server";
import { handleError, jsonError, readJson } from "@/lib/api";
import { findPlayerByCode } from "@/lib/game";
import { setPlayerId } from "@/lib/player";

/** Moves this browser onto the player a restore code belongs to. */
export async function POST(req: Request) {
  const body = await readJson(req);
  const code = typeof body?.code === "string" ? body.code : "";
  if (code.replace(/[^A-Za-z0-9]/g, "").length !== 8) {
    return jsonError("A restore code has 8 letters and numbers.", 400);
  }
  try {
    const playerId = await findPlayerByCode(code);
    if (!playerId)
      return jsonError("That code doesn't match any journey.", 404);
    await setPlayerId(playerId);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
