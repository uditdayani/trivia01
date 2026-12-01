import { AnimalSticker } from "@/components/stickers";
import { TIERS, type Tier } from "@/lib/tiers";

/** Commonest animal first: yak on the left, snow leopard on the right. */
const COMMON_FIRST = [...TIERS].reverse();

/** The six animals in a row, with the one this answer spotted lit up. */
export function SpottingStrip({ reached }: { reached: Tier }) {
  return (
    <ol
      className="flex max-w-[22rem] items-end justify-between gap-1"
      aria-label={`${reached.label}, ${reached.points} points. The animals run from yak, 20 points, to snow leopard, 100.`}
    >
      {COMMON_FIRST.map((t) => {
        const on = t.name === reached.name;
        return (
          <li key={t.name} className="flex flex-col items-center gap-1">
            <AnimalSticker
              animal={t.animal}
              dim={!on}
              className={on ? "h-12 w-12" : "h-8 w-8"}
            />
            <span
              className="font-sign text-sm font-bold tabular-nums"
              style={{ color: on ? t.color : "var(--color-haze)" }}
            >
              {t.points}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Home page key: every animal, its points and what kind of answer it is. */
export function SpottingGuide() {
  return (
    <ol className="grid grid-cols-2 gap-x-6 gap-y-7 sm:grid-cols-3">
      {COMMON_FIRST.map((t) => (
        <li key={t.name} className="flex flex-col gap-2 sm:flex-row sm:gap-3">
          <AnimalSticker animal={t.animal} className="h-16 w-16 shrink-0" />
          <div>
            <p
              className="font-sign text-xl font-bold leading-tight"
              style={{ color: t.color }}
            >
              {t.label}
            </p>
            <p className="font-sign text-lg leading-tight tabular-nums">
              {t.points} points
            </p>
            <p className="mt-1 text-sm leading-snug text-haze">{t.blurb}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
