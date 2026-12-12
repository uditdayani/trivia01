import type { AnswerResult } from "@/lib/game";
import { WRONG_COLOR, WRONG_EMOJI, tierByName, type Tier } from "@/lib/tiers";

export function tierOf(result: AnswerResult | null): Tier | null {
  return result?.correct ? tierByName(result.tier) : null;
}

/** Points an answer earned, with its boost. */
export function pointsOf(result: AnswerResult | null): number {
  return result?.correct ? result.points * (result.boost ?? 1) : 0;
}

export function emojiOf(result: AnswerResult | null): string {
  return tierOf(result)?.emoji ?? WRONG_EMOJI;
}

/** Tier colour for a correct answer, red for a wrong one. */
export function colorOf(result: AnswerResult | null): string {
  return tierOf(result)?.color ?? WRONG_COLOR;
}

/** When the next puzzle opens (midnight UTC) on the player's clock: "5:30 am". */
export function nextPuzzleTime(now = new Date()): string {
  const next = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1),
  );
  if (next.getHours() === 0 && next.getMinutes() === 0) return "midnight";
  return next
    .toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
    .toLowerCase();
}

export function formatDate(iso: string, style: "long" | "short" = "long") {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", {
    weekday: style === "long" ? "long" : "short",
    day: "numeric",
    month: style === "long" ? "long" : "short",
    timeZone: "UTC",
  });
}

/** How common this answer was today: "Said by 3 of 12." */
export function statLine(result: AnswerResult | null): string | null {
  if (!result?.correct || result.nAnswer == null || result.nCorrect == null)
    return null;
  if (result.nCorrect <= 1) return "First right answer today.";
  if (result.nAnswer <= 1) return "Nobody else said it today.";
  return `Said by ${result.nAnswer} of ${result.nCorrect} today.`;
}
