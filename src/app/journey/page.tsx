import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { AnimalSticker } from "@/components/stickers";
import {
  PACKS,
  getJourney,
  getRestoreCode,
  puzzleDate,
  type JourneyDay,
} from "@/lib/game";
import { readPlayerId } from "@/lib/player";
import {
  altitudeOn,
  campAt,
  formatMetres,
  nextCamp,
  routeFor,
  summitOf,
} from "@/lib/routes";
import { TIERS, maxDayPoints, tierByName } from "@/lib/tiers";
import { formatDate } from "../play/[pack]/scoring";
import { RestoreForm } from "./restore";

export const metadata: Metadata = {
  title: "Journey log, TriviaSummit",
};

export default function JourneyPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-5 pb-12 pt-8">
      <h1 className="font-sign text-5xl font-bold leading-[0.95] sm:text-6xl">
        Journey log
      </h1>
      <Suspense fallback={<p className="mt-4 text-haze">Opening your log…</p>}>
        <Log />
      </Suspense>
      <Link href="/" className="mt-10 inline-block underline">
        Home
      </Link>
    </main>
  );
}

async function Log() {
  await connection(); // depends on the player's cookie
  const playerId = await readPlayerId();
  let days: JourneyDay[] = [];
  let code: string | null = null;
  try {
    if (playerId) days = await getJourney(playerId);
    if (playerId && days.length > 0) code = await getRestoreCode(playerId);
  } catch {
    return (
      <p className="mt-4 text-haze">
        Your log couldn&apos;t load. Try again in a moment.
      </p>
    );
  }

  if (days.length === 0) {
    return (
      <>
        <p className="mt-4 text-lg text-haze">
          No climbs yet. Every climb you finish is logged here, no sign-up
          needed.
        </p>
        <Link href="/" className="btn btn-sign mt-6 inline-block">
          Start a climb
        </Link>
        <RestoreForm hasJourney={false} />
      </>
    );
  }

  const finished = days.filter((d) => d.done === d.questions);
  const climbs = finished.map((d) => {
    const route = routeFor(d.pack, d.date);
    const altitude = altitudeOn(route, d.total, maxDayPoints(d.questions));
    return { d, route, altitude, summit: altitude >= summitOf(route).alt };
  });
  const summits = climbs.filter((c) => c.summit).length;
  const { current, longest } = streaks(finished.map((d) => d.date));
  const average = finished.length
    ? Math.round(finished.reduce((s, d) => s + d.total, 0) / finished.length)
    : 0;
  const best = finished.reduce((m, d) => Math.max(m, d.total), 0);
  // every animal spotted, across all days (finished or not)
  const tally = new Map<string, number>();
  for (const d of days)
    for (const t of d.tiers) if (t) tally.set(t, (tally.get(t) ?? 0) + 1);
  const spottedTotal = [...tally.values()].reduce((s, n) => s + n, 0);

  const stats: [string, string][] = [
    ["Games played", `${finished.length}`],
    ["Average points", finished.length ? `${average}` : "–"],
    ["Best day", finished.length ? `${best} points` : "–"],
    ["Summits", `${summits}`],
    ["Animals spotted", `${spottedTotal}`],
    [
      "Streak",
      current > 0 ? `${current} ${current === 1 ? "day" : "days"}` : "0 days",
    ],
    ["Best streak", `${longest} ${longest === 1 ? "day" : "days"}`],
  ];

  return (
    <>
      <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-haze">{label}</dt>
            <dd className="font-sign text-3xl font-bold leading-tight tabular-nums">
              {value}
            </dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="animals-title" className="mt-8">
        <h2 id="animals-title" className="font-sign text-2xl font-bold">
          Animals spotted
        </h2>
        <ul className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-6">
          {[...TIERS].reverse().map((t) => {
            const n = tally.get(t.name) ?? 0;
            return (
              <li
                key={t.name}
                className="flex flex-col items-center text-center"
              >
                <AnimalSticker
                  animal={t.animal}
                  dim={n === 0}
                  className="h-14 w-14"
                />
                <span
                  className="mt-1 text-sm"
                  style={{ color: n ? t.color : "var(--color-haze)" }}
                >
                  {t.label}
                </span>
                <span className="font-sign text-xl font-bold tabular-nums">
                  {n}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <ol className="mt-8 border-l-2 border-dashed border-rule">
        {days.map((d) => {
          const route = routeFor(d.pack, d.date);
          const max = maxDayPoints(d.questions);
          const altitude = altitudeOn(route, d.total, max);
          const top = altitude >= summitOf(route).alt;
          const camp = campAt(route, altitude);
          const spotted = d.tiers
            .map((t) => tierByName(t))
            .filter((t) => t !== null);
          const open = d.done < d.questions;
          return (
            <li key={`${d.date}-${d.pack}`} className="relative pb-7 pl-6">
              <span
                className={`absolute -left-[7px] top-1.5 h-3 w-3 rotate-45 border-2 ${
                  top ? "border-night bg-sign" : "border-haze bg-night"
                }`}
                aria-hidden="true"
              />
              <p className="text-sm text-haze">
                {formatDate(d.date)}, {PACKS[d.pack].name}
              </p>
              <p className="font-sign text-2xl font-bold leading-tight">
                {top
                  ? summitOf(route).name
                  : camp === route.start && altitude > camp.alt
                    ? `Heading for ${nextCamp(route, altitude)?.name ?? summitOf(route).name}`
                    : camp.name}
                , {formatMetres(altitude)}
              </p>
              <p className="text-haze">
                {route.title}.{" "}
                {open
                  ? `Left after ${d.done} of ${d.questions} questions.`
                  : `${d.correct} of ${d.questions} right, ${d.total} points.`}
              </p>
              {spotted.length > 0 && (
                <ul
                  className="mt-2 flex flex-wrap gap-1"
                  aria-label="Animals spotted"
                >
                  {spotted.map((t, i) => (
                    <li key={i}>
                      <AnimalSticker animal={t.animal} className="h-8 w-8" />
                      <span className="sr-only">{t.label}</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ol>

      {code && (
        <section
          aria-labelledby="code-title"
          className="hud-panel mt-6 px-5 py-5"
        >
          <h2 id="code-title" className="font-sign text-2xl font-bold">
            Your restore code
          </h2>
          <p className="mt-2 font-sign text-4xl font-bold tracking-wider text-sign">
            {code.slice(0, 4)}-{code.slice(4)}
          </p>
          <p className="mt-2 text-haze">
            Enter it on another phone or browser to bring this log with you.
            Keep it private: anyone with it can play as you.
          </p>
        </section>
      )}
      <RestoreForm hasJourney />
    </>
  );
}

/** Current streak (ending today or yesterday) and the longest run of consecutive days. */
function streaks(dates: string[]): { current: number; longest: number } {
  const days = [...new Set(dates)]
    .map((d) => Date.parse(`${d}T00:00:00Z`) / 86_400_000)
    .sort((a, b) => a - b);
  let longest = 0;
  let run = 0;
  for (let i = 0; i < days.length; i++) {
    run = i > 0 && days[i] === days[i - 1] + 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
  }
  const today = Date.parse(`${puzzleDate()}T00:00:00Z`) / 86_400_000;
  const last = days[days.length - 1];
  const current = last === today || last === today - 1 ? run : 0;
  return { current, longest };
}
