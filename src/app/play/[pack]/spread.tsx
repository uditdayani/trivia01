"use client";

import { useEffect, useState } from "react";

type Band = { total: number; players: number };

const MAX = 1000;
const MIN_PLAYERS = 3;
const CURVE_FROM = 20;
const W = 320;
const H = 92;
const BASE = 70;

/**
 * Where today's score sits among everyone who finished this pack today.
 * Under 20 players each one is a dot; from 20 the scores become a ridge.
 */
export function ScoreSpread({
  pack,
  date,
  mine,
}: {
  pack: string;
  date: string;
  mine: number;
}) {
  const [spread, setSpread] = useState<Band[] | null>(null);

  useEffect(() => {
    let live = true;
    fetch(`/api/spread?pack=${pack}&date=${date}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => live && j && setSpread(j.spread as Band[]))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [pack, date]);

  if (!spread) return null;
  const n = spread.reduce((s, b) => s + b.players, 0);
  if (n < MIN_PLAYERS) {
    return (
      <p className="mt-4 text-sm text-haze">Too few climbers yet to compare.</p>
    );
  }

  const below = spread
    .filter((b) => b.total < mine)
    .reduce((s, b) => s + b.players, 0);
  const level = (spread.find((b) => b.total === mine)?.players ?? 1) - 1;
  const others = n - 1;
  const pct = others > 0 ? Math.round((100 * below) / others) : 0;
  const x = (t: number) => 8 + (t / MAX) * (W - 16);

  return (
    <figure className="mt-5">
      <figcaption className="text-lg">
        Higher than <strong className="text-sign">{pct}%</strong> of {n}{" "}
        climbers today
        {level > 0 && (
          <span className="text-haze">
            , level with {level} {level === 1 ? "other" : "others"}
          </span>
        )}
        .
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-2 w-full"
        role="img"
        aria-label={`Today's scores from 0 to ${MAX}. Your ${mine} points beat ${pct}% of the other ${others} climbers.`}
      >
        {n < CURVE_FROM ? (
          <Dots spread={spread} x={x} mine={mine} />
        ) : (
          <Ridge spread={spread} n={n} x={x} />
        )}
        <line
          x1={8}
          x2={W - 8}
          y1={BASE}
          y2={BASE}
          stroke="var(--color-rule)"
        />
        {[0, 500, 1000].map((t) => (
          <text
            key={t}
            x={x(t)}
            y={BASE + 16}
            textAnchor={t === 0 ? "start" : t === MAX ? "end" : "middle"}
            fontSize="11"
            fill="var(--color-haze)"
          >
            {t}
          </text>
        ))}
        {/* you */}
        <line
          x1={x(mine)}
          x2={x(mine)}
          y1={10}
          y2={BASE}
          stroke="var(--color-sign)"
          strokeWidth="2"
        />
        <text
          x={x(mine)}
          y={8}
          textAnchor={
            mine > MAX * 0.85 ? "end" : mine < MAX * 0.15 ? "start" : "middle"
          }
          fontSize="11"
          fontWeight="700"
          fill="var(--color-sign)"
        >
          You, {mine}
        </text>
      </svg>
    </figure>
  );
}

/** One dot per player, stacked where scores match. */
function Dots({
  spread,
  x,
  mine,
}: {
  spread: Band[];
  x: (t: number) => number;
  mine: number;
}) {
  return (
    <g>
      {spread.flatMap((b) =>
        Array.from({ length: b.players }, (_, k) => (
          <circle
            key={`${b.total}-${k}`}
            cx={x(b.total)}
            cy={BASE - 6 - k * 9}
            r={3.8}
            fill={
              b.total === mine && k === 0
                ? "var(--color-sign)"
                : "var(--color-glacier)"
            }
            opacity={b.total === mine && k === 0 ? 1 : 0.75}
          />
        )),
      )}
    </g>
  );
}

/** The day's scores smoothed into a ridgeline. */
function Ridge({
  spread,
  n,
  x,
}: {
  spread: Band[];
  n: number;
  x: (t: number) => number;
}) {
  const bw = 35; // smoothing width, in points
  const steps = 70;
  const ys: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * MAX;
    let d = 0;
    for (const b of spread) {
      const z = (t - b.total) / bw;
      d += b.players * Math.exp(-0.5 * z * z);
    }
    ys.push(d / n);
  }
  const peak = Math.max(...ys);
  const pts = ys.map(
    (d, i) =>
      `${x((i / steps) * MAX).toFixed(1)} ${(BASE - (d / peak) * 52).toFixed(1)}`,
  );
  return (
    <path
      d={`M${x(0)} ${BASE} L${pts.join(" L")} L${x(MAX)} ${BASE} Z`}
      fill="var(--color-glacier)"
      opacity="0.45"
    />
  );
}
