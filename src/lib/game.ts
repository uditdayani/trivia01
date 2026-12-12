import "server-only";
import { getServerSupabase } from "@/lib/supabase/server";

export const PACKS = {
  geography: {
    name: "Geography",
    live: true,
    noun: "country",
    blurb: "Countries and cities",
  },
  cricket: {
    name: "Cricket (IPL)",
    live: true,
    noun: "player",
    blurb: "Every IPL season since 2008",
  },
  "mera-bharat": {
    name: "मेरा भारत",
    live: true,
    noun: "answer",
    blurb: "Indian general knowledge",
  },
} as const;

export type PackSlug = keyof typeof PACKS;

export function isPackSlug(s: string): s is PackSlug {
  return s in PACKS;
}

/** Puzzle date in UTC, so everyone everywhere shares one puzzle per day. */
export function puzzleDate(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** A game started just before midnight UTC can be finished just after it. */
export function isPlayableDate(date: string, now = new Date()): boolean {
  const today = puzzleDate(now);
  const yesterday = puzzleDate(new Date(now.getTime() - 86_400_000));
  return date === today || date === yesterday;
}

export type RowStatus =
  "unseen" | "in_progress" | "expired" | "answered" | "late";

export type AnswerResult = {
  input: string;
  name: string | null;
  correct: boolean;
  /** fixed tier and points, set when the answer was given */
  tier: string | null;
  points: number;
  /** players today who gave this same answer, and who answered correctly at all (information only) */
  nAnswer: number | null;
  nCorrect: number | null;
  /** 1, or 2 / 3 when the player boosted this answer; points are multiplied by it */
  boost: number;
};

export type DayRow = {
  promptId: number;
  timeLimitS: number;
  status: RowStatus;
  text: string | null;
  result: AnswerResult | null;
  /** wrong guesses made on this question, oldest first */
  tried: string[];
  /** what an answer to this question is: "country", "city", "player" */
  noun: string;
  topAnswers?: { name: string; n: number }[];
  /** up to 5 example answers per tier, revealed only after the whole puzzle is done */
  examples?: { tier: string; points: number; name: string }[];
};

export const DONE: RowStatus[] = ["expired", "answered", "late"];

export class GameError extends Error {
  constructor(
    message: string,
    public readonly httpStatus = 500,
  ) {
    super(message);
  }
}

function db() {
  const supabase = getServerSupabase();
  if (!supabase)
    throw new GameError(
      "Supabase isn't configured. Set SUPABASE_URL and SUPABASE_SECRET_KEY.",
    );
  return supabase;
}

const DB_ERRORS: Record<string, [string, number]> = {
  P0002: ["You've already finished today's puzzle.", 409],
  P0003: ["Answer the current question first.", 409],
  P0004: ["That question hasn't been opened yet.", 409],
  P0005: ["A boost is 2x or 3x.", 400],
  P0006: ["You've already used that boost today.", 409],
};

function fail(error: { code?: string; message: string }): never {
  const known = error.code ? DB_ERRORS[error.code] : undefined;
  if (known) throw new GameError(known[0], known[1]);
  throw new GameError(error.message);
}

type DbDayRow = {
  ord: number;
  prompt_id: number;
  time_limit_s: number;
  status: RowStatus;
  prompt_text: string | null;
  remaining_ms: number | null;
  raw_input: string | null;
  canonical_name: string | null;
  is_correct: boolean;
  tier: string | null;
  points: number;
  n_answer: number | null;
  n_correct: number | null;
  tried: string[] | null;
  boost: number | null;
};

/** The puzzle's questions for a player. Without a player, every question is unseen. */
export async function getDay(
  pack: PackSlug,
  date: string,
  playerId: string | null,
): Promise<DayRow[]> {
  const rows = await getDayRows(pack, date, playerId);
  if (rows.length === 0) return rows;
  const { data, error } = await db()
    .from("prompts")
    .select("id, answer_kind")
    .in(
      "id",
      rows.map((r) => r.promptId),
    );
  if (error) fail(error);
  const kinds = new Map(
    (data as { id: number; answer_kind: string }[]).map((p) => [
      Number(p.id),
      p.answer_kind,
    ]),
  );
  return rows.map((r) => ({
    ...r,
    noun: nounFor(kinds.get(r.promptId)) ?? PACKS[pack].noun,
  }));
}

/** What the answer box asks for, by the question's kind of answer. */
const NOUNS: Record<string, string> = {
  country: "country",
  city: "city",
  player: "player",
  state: "state or UT",
  river: "river",
  place: "place",
  language: "language",
  person: "name",
  film: "film",
};
function nounFor(kind: string | undefined): string | undefined {
  return kind ? (NOUNS[kind] ?? kind) : undefined;
}

async function getDayRows(
  pack: PackSlug,
  date: string,
  playerId: string | null,
): Promise<DayRow[]> {
  if (!playerId) {
    const { data, error } = await db().rpc("todays_prompts", {
      p_pack_slug: pack,
      p_date: date,
    });
    if (error) fail(error);
    return (data as { id: number; time_limit_s: number }[]).map((r) => ({
      promptId: Number(r.id),
      timeLimitS: r.time_limit_s,
      status: "unseen",
      text: null,
      result: null,
      tried: [],
      noun: PACKS[pack].noun,
    }));
  }
  const { data, error } = await db().rpc("player_day", {
    p_player_id: playerId,
    p_pack_slug: pack,
    p_date: date,
  });
  if (error) fail(error);
  return (data as DbDayRow[]).map((r) => ({
    promptId: Number(r.prompt_id),
    timeLimitS: r.time_limit_s,
    status: r.status,
    text: r.prompt_text,
    tried: r.tried ?? [],
    noun: PACKS[pack].noun,
    result:
      r.status === "answered" || r.status === "late"
        ? {
            input: r.raw_input ?? "",
            name: r.canonical_name,
            correct: r.is_correct,
            tier: r.tier,
            points: r.points,
            nAnswer: r.n_answer,
            nCorrect: r.n_correct,
            boost: Number(r.boost ?? 1),
          }
        : null,
  }));
}

export const EXAMPLES_PER_TIER = 5;

/** Adds what's only shown after finishing: the most given answers and example answers per tier. */
export async function withTopAnswers(
  rows: DayRow[],
  date: string,
): Promise<DayRow[]> {
  return Promise.all(
    rows.map(async (row) => {
      const [top, ex] = await Promise.all([
        db().rpc("top_answers", {
          p_prompt_id: row.promptId,
          p_date: date,
          p_limit: 3,
        }),
        db().rpc("tier_examples", {
          p_prompt_id: row.promptId,
          p_per_tier: EXAMPLES_PER_TIER,
        }),
      ]);
      if (top.error) fail(top.error);
      if (ex.error) fail(ex.error);
      return {
        ...row,
        topAnswers: (top.data as { canonical_name: string; n: number }[]).map(
          (t) => ({ name: t.canonical_name, n: t.n }),
        ),
        examples: (
          ex.data as { tier: string; points: number; canonical_name: string }[]
        ).map((e) => ({
          tier: e.tier,
          points: e.points,
          name: e.canonical_name,
        })),
      };
    }),
  );
}

export async function startPrompt(
  playerId: string,
  pack: PackSlug,
  date: string,
  promptId: number,
) {
  const { data, error } = await db().rpc("start_prompt", {
    p_player_id: playerId,
    p_pack_slug: pack,
    p_date: date,
    p_prompt_id: promptId,
  });
  if (error) fail(error);
  const row = (
    data as {
      prompt_text: string;
      time_limit_s: number;
      remaining_ms: number;
    }[]
  )[0];
  return {
    text: row.prompt_text,
    timeLimitS: row.time_limit_s,
    remainingMs: row.remaining_ms,
  };
}

export type SubmitResult = AnswerResult & {
  /**
   * retry = wrong but the question is still open.
   * ambiguous = a bare surname several players share; not counted as a guess.
   */
  status: "answered" | "retry" | "ambiguous" | "late" | "duplicate";
  guessesLeft: number;
  /** ambiguous only: how many players share the surname typed */
  sameName: number | null;
};

/** final = the clock ran out, so this guess ends the question either way. */
export async function submitAnswer(
  playerId: string,
  date: string,
  promptId: number,
  input: string,
  final: boolean,
  boost: number,
): Promise<SubmitResult> {
  const { data, error } = await db().rpc("submit_answer", {
    p_player_id: playerId,
    p_date: date,
    p_prompt_id: promptId,
    p_input: input,
    p_final: final,
    p_boost: boost,
  });
  if (error) fail(error);
  const r = (
    data as {
      status: SubmitResult["status"];
      canonical_name: string | null;
      is_correct: boolean;
      tier: string | null;
      points: number;
      n_answer: number | null;
      n_correct: number | null;
      guesses_left: number;
      same_name: number | null;
      boost: number | null;
    }[]
  )[0];
  return {
    status: r.status,
    input,
    name: r.canonical_name,
    correct: r.is_correct,
    tier: r.tier,
    points: r.points,
    nAnswer: r.n_answer,
    nCorrect: r.n_correct,
    guessesLeft: r.guesses_left,
    sameName: r.same_name,
    boost: Number(r.boost ?? 1),
  };
}

/** Finished players' totals for a pack's day: points, and how many players scored exactly that. */
export async function getScoreSpread(
  pack: PackSlug,
  date: string,
): Promise<{ total: number; players: number }[]> {
  const { data, error } = await db().rpc("score_spread", {
    p_pack_slug: pack,
    p_date: date,
  });
  if (error) fail(error);
  return (data as { total: number; players: number }[]).map((r) => ({
    total: Number(r.total),
    players: Number(r.players),
  }));
}

export type JourneyDay = {
  date: string;
  pack: PackSlug;
  total: number;
  correct: number;
  /** questions finished (answered or timed out) out of `questions` */
  done: number;
  questions: number;
  /** tier id per question in puzzle order, null where no points */
  tiers: (string | null)[];
  /** 1, 2 or 3 per question in puzzle order */
  boosts: number[];
};

/** Every day this player opened a question, newest first. */
export async function getJourney(playerId: string): Promise<JourneyDay[]> {
  const { data, error } = await db().rpc("player_journey", {
    p_player_id: playerId,
  });
  if (error) fail(error);
  return (
    data as {
      puzzle_date: string;
      pack_slug: string;
      total: number;
      correct: number;
      done: number;
      questions: number;
      tiers: (string | null)[];
      boosts: number[] | null;
    }[]
  )
    .filter((r) => isPackSlug(r.pack_slug))
    .map((r) => ({
      date: r.puzzle_date,
      pack: r.pack_slug as PackSlug,
      total: Number(r.total),
      correct: Number(r.correct),
      done: Number(r.done),
      questions: Number(r.questions),
      tiers: r.tiers ?? [],
      boosts: (r.boosts ?? []).map(Number),
    }));
}

/** The player's restore code, made the first time it's asked for. */
export async function getRestoreCode(playerId: string): Promise<string> {
  const { data, error } = await db().rpc("player_restore_code", {
    p_player_id: playerId,
  });
  if (error) fail(error);
  return data as string;
}

/** The player a restore code belongs to, or null. */
export async function findPlayerByCode(code: string): Promise<string | null> {
  const { data, error } = await db().rpc("player_by_restore_code", {
    p_code: code,
  });
  if (error) fail(error);
  return (data as string | null) ?? null;
}
