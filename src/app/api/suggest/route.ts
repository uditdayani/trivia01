import { NextResponse } from "next/server";
import { jsonError, readJson } from "@/lib/api";
import { isPackSlug } from "@/lib/game";
import { ensurePlayerId } from "@/lib/player";
import { getServerSupabase } from "@/lib/supabase/server";

const PER_DAY = 5;

function clean(value: unknown, max: number): string {
  return typeof value === "string"
    ? value.replace(/\s+/g, " ").trim().slice(0, max)
    : "";
}

/** Saves a player's suggested question for review. Never shown to other players. */
export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body) return jsonError("Send the form as JSON.", 400);

  // a field people can't see; bots fill it in
  if (clean(body.website, 200)) return new NextResponse(null, { status: 204 });

  const pack = body.pack;
  if (typeof pack !== "string" || !isPackSlug(pack))
    return jsonError("Choose a pack for your question.", 400);

  const question = clean(body.question, 400);
  if (question.length < 10)
    return jsonError("Write a question of at least 10 characters.", 400);
  if (question.length > 200)
    return jsonError("Keep the question under 200 characters.", 400);

  const rawAnswers = Array.isArray(body.answers)
    ? body.answers
    : clean(body.answers, 400).split(",");
  const answers = rawAnswers
    .map((a) => clean(a, 60))
    .filter(Boolean)
    .slice(0, 5);

  const credit = clean(body.credit, 40) || null;

  const supabase = getServerSupabase();
  if (!supabase)
    return jsonError(
      "Suggestions aren't open right now. Try again later.",
      503,
    );

  const playerId = await ensurePlayerId();
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count } = await supabase
    .from("question_suggestions")
    .select("id", { count: "exact", head: true })
    .eq("player_id", playerId)
    .gte("created_at", since);
  if ((count ?? 0) >= PER_DAY) {
    return jsonError(
      `That's ${PER_DAY} questions today, the daily limit. Send more tomorrow.`,
      429,
    );
  }

  const { data: packRow } = await supabase
    .from("packs")
    .select("id")
    .eq("slug", pack)
    .maybeSingle();
  if (!packRow) return jsonError("Choose a pack for your question.", 400);

  const { error } = await supabase.from("question_suggestions").insert({
    pack_id: packRow.id,
    question,
    example_answers: answers,
    credit_name: credit,
    player_id: playerId,
  });
  if (error) {
    console.error("suggestion insert failed", error.message);
    return jsonError("Your question didn't save. Try again in a moment.", 500);
  }
  return NextResponse.json({ ok: true });
}
