"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import type { DayRow } from "@/lib/game";
import { TIERS, maxDayPoints } from "@/lib/tiers";
import { track } from "@/lib/track";
import { ClimbScene } from "@/components/climb";
import { AnimalSticker } from "@/components/stickers";
import { ClimbHud } from "./hud";
import { ScoreSpread } from "./spread";
import {
  altitudeOn,
  campAt,
  formatMetres,
  nextCamp,
  routeFor,
  summitOf,
  zoneAt,
} from "@/lib/routes";
import {
  colorOf,
  emojiOf,
  formatDate,
  pointsOf,
  statLine,
  tierOf,
  nextPuzzleTime,
} from "./scoring";

export function Results({
  pack,
  packName,
  date,
  rows,
}: {
  pack: string;
  packName: string;
  date: string;
  rows: DayRow[];
}) {
  const total = rows.reduce((sum, r) => sum + pointsOf(r.result), 0);
  const correct = rows.filter((r) => r.result?.correct).length;
  const max = maxDayPoints(rows.length);
  const route = routeFor(pack, date);
  const altitude = altitudeOn(route, total, max);
  const camp = campAt(route, altitude);
  const summit = summitOf(route);
  const zone = zoneAt(route, altitude);
  const where =
    altitude >= summit.alt
      ? summit.name
      : camp === route.start
        ? altitude > camp.alt
          ? `Heading for ${nextCamp(route, altitude)?.name ?? summit.name}`
          : `Still at ${camp.name}`
        : camp.name;

  return (
    <section aria-labelledby="results-title">
      <ClimbScene
        route={route}
        altitude={altitude}
        from={route.start.alt}
        label={`${route.title}. You climbed from ${route.start.name} to ${formatMetres(altitude)}, in ${zone.name.toLowerCase()}.`}
        fill
        shift={0.17}
      />
      <ClimbHud
        route={route}
        altitude={altitude}
        rows={rows}
        index={-1}
        linkCamps
      />

      {/* scrolls over the mountain: on a phone it starts low so the climb
          shows first; on a wide screen it's a column on the left */}
      <div className="pointer-events-none fixed inset-0 z-20 overflow-y-auto overscroll-contain px-4 pb-6 pt-[52vh] lg:right-auto lg:w-[29rem] lg:px-0 lg:pl-8 lg:pt-32">
        <div className="pointer-events-auto space-y-3">
          <div className="hud-panel px-5 py-5 lg:px-7 lg:py-6">
            <p className="text-haze">
              {packName}, {formatDate(date)}
            </p>
            <h1
              id="results-title"
              className="mt-1 font-sign text-5xl font-bold leading-[0.95]"
            >
              {where}
            </h1>
            <p className="mt-2 text-lg">
              {correct} of {rows.length} right, {total} points
            </p>
            <ScoreSpread pack={pack} date={date} mine={total} />
            <Spotted rows={rows} />
            <ShareCard
              pack={pack}
              packName={packName}
              date={date}
              rows={rows}
              total={total}
              max={max}
            />
          </div>

          <ol className="hud-panel divide-y divide-rule px-5 lg:px-7">
            {rows.map((r, i) => (
              <ResultRow key={r.promptId} row={r} n={i + 1} />
            ))}
          </ol>

          <p className="hud-panel px-5 py-4 text-haze lg:px-7">
            Got a good question?{" "}
            <Link href="/suggest" className="text-ink underline">
              Suggest one
            </Link>
            .{" "}
            <Link href="/journey" className="ml-2 text-ink underline">
              Your journey log
            </Link>{" "}
            <Link href="/" className="ml-2 text-ink underline">
              Home
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}

/** The animals spotted today, in question order. */
function Spotted({ rows }: { rows: DayRow[] }) {
  const seen = rows.map((r) => tierOf(r.result)).filter((t) => t !== null);
  if (seen.length === 0) return null;
  return (
    <ul className="mt-4 flex flex-wrap gap-2" aria-label="Animals spotted">
      {seen.map((t, i) => (
        <li key={i}>
          <AnimalSticker animal={t.animal} className="h-12 w-12" />
          <span className="sr-only">{t.label}</span>
        </li>
      ))}
    </ul>
  );
}

function ResultRow({ row, n }: { row: DayRow; n: number }) {
  const tier = tierOf(row.result);
  const r = row.result;
  return (
    <li
      id={`q${n}`}
      className="grid scroll-mt-24 grid-cols-[1.5rem_1fr_auto] gap-x-3 py-4 target:bg-sign/5"
    >
      <span className="font-sign text-lg font-semibold text-haze tabular-nums">
        {n}
      </span>
      <div>
        <p className="font-medium">{row.text ?? "Question not opened"}</p>
        <p style={{ color: colorOf(r) }}>{describe(row)}</p>
        {tier && (
          <p className="text-sm text-haze">
            <span className="font-semibold" style={{ color: tier.color }}>
              {tier.label}
            </span>
            . {statLine(r)}
          </p>
        )}
        {row.topAnswers && row.topAnswers.length > 0 && (
          <p className="text-sm text-haze">
            Most said: {row.topAnswers.map((t) => t.name).join(", ")}
          </p>
        )}
        <BetterAnswers row={row} />
      </div>
      <span className="text-right">
        <span
          className="block font-sign text-2xl font-bold tabular-nums"
          style={{ color: tier ? tier.color : undefined }}
        >
          {pointsOf(r)}
        </span>
        {(r?.boost ?? 1) > 1 && (
          <span className="block bg-sign px-1 text-center font-sign text-sm font-bold text-sign-ink">
            {r?.boost}×
          </span>
        )}
        {tier ? (
          <AnimalSticker
            animal={tier.animal}
            className="ml-auto mt-0.5 block h-9 w-9"
          />
        ) : (
          <span aria-hidden="true">{emojiOf(r)}</span>
        )}
      </span>
    </li>
  );
}

const noSubscribe = () => () => {};

/** Example answers from every tier above what the player scored, grouped by tier. */
function BetterAnswers({ row }: { row: DayRow }) {
  // the answer's own tier value: a boost multiplies points, not how rare the answer was
  const scored = row.result?.correct ? row.result.points : 0;
  const mine = row.result?.name;
  const higher = TIERS.filter((t) => t.points > scored)
    .map((t) => ({
      tier: t,
      names: (row.examples ?? []).filter(
        (e) => e.tier === t.name && e.name !== mine,
      ),
    }))
    .filter((g) => g.names.length > 0);
  if (higher.length === 0) return null;
  return (
    <details className="group mt-2">
      <summary className="cursor-pointer list-none text-sm text-glacier underline-offset-2 hover:underline">
        <span className="group-open:hidden">Better answers</span>
        <span className="hidden group-open:inline">Hide</span>
      </summary>
      <dl className="mt-2 space-y-1 text-sm">
        {higher.map(({ tier, names }) => (
          <div key={tier.name} className="grid grid-cols-[8.5rem_1fr] gap-2">
            <dt className="font-semibold" style={{ color: tier.color }}>
              {tier.label}{" "}
              <span className="font-normal text-haze">{tier.points}</span>
            </dt>
            <dd>{names.map((n) => n.name).join(", ")}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

function NextPuzzle() {
  // the next midnight UTC, in the player's own clock ("5:30 am" in India)
  const label = useSyncExternalStore(
    noSubscribe,
    () => nextPuzzleTime(),
    () => "",
  );
  if (!label) return null;
  return <span className="text-haze">Next climb at {label}</span>;
}

function describe(row: DayRow): string {
  const r = row.result;
  const tried = row.tried?.length ?? 0;
  if (row.status === "expired" || (r && !r.input && !r.name)) {
    return tried > 0 ? "No right answer" : "No answer";
  }
  if (row.status === "late") return "Too late";
  if (!r) return "No answer";
  if (r.correct) return `✓ ${r.name}`;
  if (r.name) return `✗ ${r.name}`;
  return `✗ “${r.input}”`;
}

function ShareCard({
  pack,
  packName,
  date,
  rows,
  total,
  max,
}: {
  pack: string;
  packName: string;
  date: string;
  rows: DayRow[];
  total: number;
  max: number;
}) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  // the site's address, read only in the browser (empty during server render)
  const url = useSyncExternalStore(
    noSubscribe,
    () => window.location.origin,
    () => "",
  );
  const route = routeFor(pack, date);
  const altitude = altitudeOn(route, total, max);
  const text = [
    `TriviaSummit: ${packName}, ${formatDate(date, "short")}`,
    route.title,
    `${rows.map((r) => emojiOf(r.result)).join("")} ${total}/${max}`,
    altitude >= summitOf(route).alt
      ? `Summit, ${formatMetres(altitude)}`
      : `Reached ${campAt(route, altitude).name}, ${formatMetres(altitude)}`,
    url,
  ]
    .filter(Boolean)
    .join("\n");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
      track("result_copy", pack, date, { score: total });
    } catch {
      setState("manual");
    }
  }

  return (
    <div className="mt-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" onClick={copy} className="btn btn-sign">
          {state === "copied" ? "Copied" : "Copy result"}
        </button>
        <NextPuzzle />
      </div>
      <p role="status" className="text-haze">
        {state === "manual" && "Copying was blocked. Copy this instead:"}
      </p>
      {state === "manual" && (
        <pre className="mt-2 whitespace-pre-wrap font-sans leading-snug">
          {text}
        </pre>
      )}
    </div>
  );
}
