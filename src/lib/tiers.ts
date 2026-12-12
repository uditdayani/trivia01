// Rarity tiers, rarest first. Players see each tier as an animal you might
// spot on a trek, from the yak everyone sees to the snow leopard almost nobody
// does. `name` is the tier's id: it's what the database, the pipeline and the
// tier files store, so it keeps the original mountain names.
// Each answer's tier is fixed per question before anyone plays
// (pipeline/data/<pack>_tiers.json) and stored with its points on the answer.
// Keep names and points in sync with pipeline/tiers.py.
import type { Animal } from "@/components/stickers";

export type Tier = {
  /** stored id ("Everest"); never shown to players */
  name: string;
  /** what players see ("Snow leopard") */
  label: string;
  animal: Animal;
  points: number;
  /** what kind of answer lands here */
  blurb: string;
  /** height in metres this tier is worth on the climb */
  elevation: number;
  emoji: string;
  /** the tier's colour (CSS variable from globals.css), matching its emoji square */
  color: string;
};

export const TIERS: readonly Tier[] = [
  {
    name: "Everest",
    label: "Snow leopard",
    animal: "snowleopard",
    points: 100,
    blurb: "Almost nobody says it",
    elevation: 8849,
    emoji: "🟪",
    color: "var(--color-everest)",
  },
  {
    name: "Aconcagua",
    label: "Red panda",
    animal: "redpanda",
    points: 85,
    blurb: "Few think of it",
    elevation: 6961,
    emoji: "🟦",
    color: "var(--color-aconcagua)",
  },
  {
    name: "Kilimanjaro",
    label: "Musk deer",
    animal: "muskdeer",
    points: 70,
    blurb: "Rarely said first",
    elevation: 5895,
    emoji: "🟩",
    color: "var(--color-kilimanjaro)",
  },
  {
    name: "Mont Blanc",
    label: "Bear",
    animal: "bear",
    points: 55,
    blurb: "Past the obvious",
    elevation: 4806,
    emoji: "🟨",
    color: "var(--color-montblanc)",
  },
  {
    name: "Fuji",
    label: "Mountain goat",
    animal: "goat",
    points: 40,
    blurb: "Nearly obvious",
    elevation: 3776,
    emoji: "🟧",
    color: "var(--color-fuji)",
  },
  {
    name: "Wycheproof",
    label: "Yak",
    animal: "yak",
    points: 20,
    blurb: "Everyone says it",
    elevation: 148,
    emoji: "🟫",
    color: "var(--color-wycheproof)",
  },
] as const;

export const WRONG_EMOJI = "⬛";
export const WRONG_COLOR = "var(--color-flag)";
export const MAX_POINTS = TIERS[0].points;

/** Each day a player may double one answer and triple another. */
export const BOOSTS = [2, 3] as const;

/** The most a day of n questions can score: every answer 100, with both boosts. */
export function maxDayPoints(questions: number): number {
  return (
    questions * MAX_POINTS +
    BOOSTS.reduce((s, b) => s + (b - 1) * MAX_POINTS, 0)
  );
}

export function tierByName(name: string | null | undefined): Tier | null {
  return TIERS.find((t) => t.name === name) ?? null;
}
