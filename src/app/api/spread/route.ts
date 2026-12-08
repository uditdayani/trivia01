import { NextResponse } from "next/server";
import { handleError, jsonError } from "@/lib/api";
import { getScoreSpread, isPackSlug, isPlayableDate } from "@/lib/game";

/** How today's finished players scored, for the chart on the results screen. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const pack = url.searchParams.get("pack") ?? "";
  const date = url.searchParams.get("date") ?? "";
  if (!isPackSlug(pack)) return jsonError("Unknown pack.", 400);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !isPlayableDate(date)) {
    return jsonError("That puzzle has closed.", 410);
  }
  try {
    const spread = await getScoreSpread(pack, date);
    return NextResponse.json(
      { spread },
      // shared by everyone, so the CDN can serve it for a minute
      {
        headers: {
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
        },
      },
    );
  } catch (e) {
    return handleError(e);
  }
}
