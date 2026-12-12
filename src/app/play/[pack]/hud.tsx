import Link from "next/link";
import type { DayRow, RowStatus } from "@/lib/game";
import {
  formatMetres,
  nextCamp,
  zoneAt,
  type Route as ClimbRoute,
} from "@/lib/routes";
import { AnimalSticker } from "@/components/stickers";
import { tierOf } from "./scoring";

const DONE: RowStatus[] = ["expired", "answered", "late"];

/**
 * What sits along the top of the climb: your altitude and the ground you're
 * on at the left, the seven questions in the middle, and a trail sign to the
 * next camp at the right.
 */
export function ClimbHud({
  route,
  altitude,
  rows,
  index,
  linkCamps = false,
}: {
  route: ClimbRoute;
  altitude: number;
  rows: DayRow[];
  index: number;
  /** results: each camp mark jumps to that answer */
  linkCamps?: boolean;
}) {
  const zone = zoneAt(route, altitude);
  const ahead = nextCamp(route, altitude);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-20 grid grid-cols-[1fr_auto] items-start gap-x-3 gap-y-1 px-4 pt-3 sm:grid-cols-[1fr_auto_1fr] sm:px-6 sm:pt-4">
      <div className="pointer-events-auto">
        <Link
          href="/"
          className="font-sign text-base font-bold text-haze hover:text-ink"
        >
          TriviaSummit
        </Link>
        <p className="whitespace-nowrap font-sign text-3xl font-extrabold leading-none tabular-nums sm:text-4xl">
          {formatMetres(altitude)}
        </p>
        <p className="mt-0.5 hidden text-sm text-haze sm:block">{zone.name}</p>
      </div>
      <div className="pointer-events-auto order-3 col-span-2 flex items-center justify-center gap-3 sm:order-2 sm:col-span-1 sm:flex-col sm:gap-0 sm:pt-1">
        <Route rows={rows} index={index} link={linkCamps} />
        {index >= 0 && (
          <p className="text-sm text-haze sm:mt-1">
            Question {index + 1} of {rows.length}
          </p>
        )}
      </div>
      <div className="order-2 flex justify-end sm:order-3 sm:pr-14">
        {ahead ? (
          <p className="trail-sign whitespace-nowrap bg-sign py-1.5 pl-3 pr-9 font-sign leading-tight text-sign-ink">
            <span className="block text-base font-bold sm:text-lg">
              {ahead.name}
            </span>
            <span className="block text-sm font-semibold">
              {(ahead.alt - altitude).toLocaleString("en-GB")} m up
              <span className="hidden sm:inline">
                , at {formatMetres(ahead.alt)}
              </span>
            </span>
          </p>
        ) : (
          <p className="trail-sign bg-sign py-1.5 pl-3 pr-9 font-sign text-lg font-bold text-sign-ink">
            On top
          </p>
        )}
      </div>
    </div>
  );
}

/** The day's seven questions as marks: done ones take their tier's colour. */
function Route({
  rows,
  index,
  link,
}: {
  rows: DayRow[];
  index: number;
  link: boolean;
}) {
  return (
    <ol className="relative flex items-center gap-1" aria-label="Questions">
      <span
        className="absolute inset-x-2 top-1/2 h-0 border-t-2 border-dashed border-rule"
        aria-hidden="true"
      />
      {rows.map((r, i) => {
        const done = DONE.includes(r.status);
        const tier = done ? tierOf(r.result) : null;
        const current = i === index && !done;
        const label = done
          ? tier
            ? `${tier.label}, ${r.result?.points} points`
            : "no points"
          : current
            ? "you are here"
            : "to come";
        return (
          <li
            key={r.promptId}
            className="relative z-10 flex h-7 w-7 items-center justify-center"
          >
            {link && (
              <a
                href={`#q${i + 1}`}
                className="absolute -inset-1 z-10 rounded-sm"
                aria-label={`Answer ${i + 1}`}
              />
            )}
            {done && tier ? (
              <AnimalSticker
                animal={tier.animal}
                tilt={false}
                className="h-7 w-7"
              />
            ) : done ? (
              <svg
                viewBox="0 0 12 12"
                className="h-3.5 w-3.5"
                aria-hidden="true"
              >
                <path
                  d="M2 2 L10 10 M10 2 L2 10"
                  stroke="var(--color-flag)"
                  strokeWidth="2.2"
                  strokeLinecap="square"
                />
              </svg>
            ) : (
              <span
                className={`h-3.5 w-3.5 rotate-45 border-2 ${
                  current
                    ? "camp-current border-sign bg-sign"
                    : "border-haze/60 bg-night"
                }`}
                aria-hidden="true"
              />
            )}
            {done && (r.result?.boost ?? 1) > 1 && (
              <span
                className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 bg-sign px-0.5 font-sign text-[10px] font-bold leading-none text-sign-ink"
                aria-hidden="true"
              >
                {r.result?.boost}×
              </span>
            )}
            <span className="sr-only">
              Camp {i + 1}: {label}
              {done && (r.result?.boost ?? 1) > 1
                ? `, boosted ${r.result?.boost}×`
                : ""}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
