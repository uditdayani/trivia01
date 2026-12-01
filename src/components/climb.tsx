"use client";

// The day's route, side on. The mountain is drawn to the route's real height
// range, camps sit at their real altitudes, and the scenery is banded by the
// vegetation zones you pass through. The view follows the climber up.

import { useEffect, useRef, useState } from "react";
import {
  type Route,
  type ZoneKind,
  campAt,
  summitOf,
  zoneAt,
} from "@/lib/routes";

const W = 700;
const WORLD_H = 860;
const VIEW_H = 440;
const BASE_Y = WORLD_H - 60;
const TOP_Y = 120;
const SUMMIT_X = 430;
const LEFT_FOOT = 20;
const RIGHT_FOOT = 760;

/** Ground colours for each zone kind, drawn from the dusk palette. */
const GROUND: Record<ZoneKind, { fill: string; mark: string }> = {
  forest: { fill: "#1d3530", mark: "#2f5a4b" },
  meadow: { fill: "#33402f", mark: "#56684a" },
  desert: { fill: "#40384a", mark: "#5e5368" },
  glacier: { fill: "#a9bbd0", mark: "#7f95b0" },
  deathzone: { fill: "#c9d3e0", mark: "#2a3042" },
};

function seeded(seed: string) {
  let s = 0;
  for (const c of seed) s = (s * 31 + c.charCodeAt(0)) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function easeOutExpo(t: number) {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

type Geometry = {
  yOf: (alt: number) => number;
  leftX: (y: number) => number;
  face: string;
  trail: { x: number; y: number; alt: number; name: string; i: number }[];
};

function geometry(route: Route): Geometry {
  const lo = route.start.alt;
  const hi = summitOf(route).alt;
  const yOf = (alt: number) =>
    BASE_Y - ((alt - lo) / (hi - lo)) * (BASE_Y - TOP_Y);
  const leftX = (y: number) =>
    SUMMIT_X - ((y - TOP_Y) / (BASE_Y - TOP_Y)) * (SUMMIT_X - LEFT_FOOT);
  const rightX = (y: number) =>
    SUMMIT_X + ((y - TOP_Y) / (BASE_Y - TOP_Y)) * (RIGHT_FOOT - SUMMIT_X);

  // a ragged outline, the same every time this route is drawn
  const rand = seeded(route.id);
  const pts: [number, number][] = [[LEFT_FOOT - 40, WORLD_H + 900]];
  const steps = 26;
  for (let k = 0; k <= steps; k++) {
    const y = BASE_Y + 40 - (k / steps) * (BASE_Y + 40 - TOP_Y);
    const jag = k === steps ? 0 : (rand() - 0.5) * 34;
    pts.push([leftX(y) - 18 + jag, y]);
  }
  pts.push([SUMMIT_X, TOP_Y - 4]);
  for (let k = steps; k >= 0; k--) {
    const y = BASE_Y + 40 - (k / steps) * (BASE_Y + 40 - TOP_Y);
    const jag = k === steps ? 0 : (rand() - 0.5) * 30;
    pts.push([rightX(y) + 14 + jag, y]);
  }
  pts.push([RIGHT_FOOT + 60, WORLD_H + 900]);
  const face = `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(" L")} Z`;

  // switchbacks: each stop alternates between the left and right of the face
  const all = [route.start, ...route.stops];
  const trail = all.map((s, i) => {
    const y = yOf(s.alt);
    const last = i === all.length - 1;
    const span = SUMMIT_X - leftX(y);
    const x = last ? SUMMIT_X : leftX(y) + span * (i % 2 === 0 ? 0.32 : 0.86);
    return { x, y, alt: s.alt, name: s.name, i };
  });
  return { yOf, leftX, face, trail };
}

/** Where on the trail a given altitude falls. */
function pointAt(g: Geometry, alt: number) {
  const t = g.trail;
  if (alt <= t[0].alt) return { x: t[0].x, y: t[0].y, seg: 0 };
  for (let i = 1; i < t.length; i++) {
    if (alt <= t[i].alt) {
      const a = t[i - 1];
      const b = t[i];
      const f = b.alt === a.alt ? 1 : (alt - a.alt) / (b.alt - a.alt);
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, seg: i };
    }
  }
  const end = t[t.length - 1];
  return { x: end.x, y: end.y, seg: t.length };
}

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** Animate a number towards a target with an exponential ease-out. */
function useTween(target: number, ms: number, from?: number) {
  const [value, setValue] = useState(from ?? target);
  const current = useRef(from ?? target);
  useEffect(() => {
    const start = current.current;
    if (start === target) return;
    if (prefersReducedMotion()) {
      current.current = target;
      const id = requestAnimationFrame(() => setValue(target));
      return () => cancelAnimationFrame(id);
    }
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      const v = start + (target - start) * easeOutExpo(p);
      current.current = v;
      setValue(v);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return value;
}

export function ClimbScene({
  route,
  altitude,
  from,
  resting = false,
  label,
  fill = false,
  shift = 0,
}: {
  route: Route;
  /** metres reached so far */
  altitude: number;
  /** animate up from here on first draw (results screen) */
  from?: number;
  /** the last answer was wrong: pitch a tent where the climber stands */
  resting?: boolean;
  /** accessible description of where the climber is */
  label: string;
  /**
   * Fill the whole screen behind the game, with its own camera (wheel, drag
   * or swipe to look around) and an altimeter rail on the right edge.
   * Otherwise the scene is a scrollable strip inside the page.
   */
  fill?: boolean;
  /**
   * On wide screens, move the mountain right by this share of the view, to
   * leave room for a panel on the left.
   */
  shift?: number;
}) {
  const g = geometry(route);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { width, height } = useRenderedSize(scrollRef);
  // Drawing scale. In the page strip, 700 world units fill a phone's width and
  // wider screens show more landscape instead of zooming. Full screen, the
  // mountain is sized to the screen's height, or its width on a phone.
  const scale = fill
    ? Math.min(width / (W * 0.85), height / (WORLD_H * 0.95))
    : Math.min(width / W, 0.9);
  const viewW = width / scale;
  const viewX = -(viewW - W) / 2 - (width >= 1024 ? viewW * shift : 0);
  const viewH = fill ? height / scale : VIEW_H;
  // labels around 16px (names) and 12.5px (heights) on screen at any scale
  const nameSize = 16 / scale;
  const altSize = 12.5 / scale;
  const shown = useTween(altitude, from !== undefined ? 2600 : 1300, from);
  const here = pointAt(g, shown);
  const zone = zoneAt(route, shown);

  // The scene is a window onto the whole mountain. It follows the climber,
  // until the player scrolls or drags it themselves to look along the route.
  const following = useRef(true);
  const [scrollY, setScrollY] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  useEffect(() => {
    following.current = true; // a new answer: go back to the climber
  }, [altitude]);
  useEffect(() => {
    const box = scrollRef.current;
    if (!box || !following.current) return;
    const y = (here.y / WORLD_H) * box.scrollHeight;
    box.scrollTop = y - box.clientHeight * 0.58;
  }, [here.y, width]);
  const stopFollowing = () => {
    following.current = false;
  };

  // Full-screen camera: follows the climber (a little below the middle, clear
  // of the question at the top) until the player looks around; their view is
  // kept until the next answer moves the climber.
  const [pan, setPan] = useState<{ y: number; at: number } | null>(null);
  const camMin = TOP_Y - 70 - viewH * 0.4;
  const camMax = BASE_Y + 90 - viewH * 0.78;
  const clampCam = (y: number) =>
    camMin > camMax
      ? (camMin + camMax) / 2
      : Math.max(camMin, Math.min(camMax, y));
  const camY = clampCam(
    pan && pan.at === altitude ? pan.y : here.y - viewH * 0.62,
  );
  const lookAt = (alt: number) =>
    setPan({ y: clampCam(g.yOf(alt) - viewH * 0.55), at: altitude });

  // mouse drag to look up and down; a press that barely moves still clicks
  const drag = useRef<{ y: number; top: number; moved: boolean } | null>(null);
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    stopFollowing();
    if (fill) {
      drag.current = { y: e.clientY, top: camY, moved: false };
      return;
    }
    if (e.pointerType !== "mouse" || !scrollRef.current) return;
    drag.current = {
      y: e.clientY,
      top: scrollRef.current.scrollTop,
      moved: false,
    };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || !scrollRef.current) return;
    if (Math.abs(e.clientY - d.y) > 4) d.moved = true;
    if (!d.moved) return;
    if (fill)
      setPan({ y: clampCam(d.top - (e.clientY - d.y) / scale), at: altitude });
    else scrollRef.current.scrollTop = d.top - (e.clientY - d.y);
  };
  const onPointerUp = () => {
    setTimeout(() => (drag.current = null), 0);
  };
  const wasDrag = () => drag.current?.moved === true;

  // distant ranges move at a fraction of the scroll, for depth
  const depth = fill ? camY - camMax : scrollY / scale - (WORLD_H - VIEW_H);
  const far = depth * 0.55;
  const mid = depth * 0.3;
  const near = depth * 0.12;

  const lo = route.start.alt;
  const hi = summitOf(route).alt;
  const bands = route.zones.map((z, i) => {
    const top =
      i + 1 < route.zones.length ? route.zones[i + 1].from : hi + (hi - lo);
    return {
      z,
      y0: g.yOf(Math.min(top, hi + (hi - lo))),
      y1: i === 0 ? WORLD_H : g.yOf(z.from),
    };
  });

  const walked = [
    ...g.trail.slice(0, here.seg).map((p) => `${p.x} ${p.y}`),
    `${here.x} ${here.y}`,
  ];
  const ahead = [
    `${here.x} ${here.y}`,
    ...g.trail.slice(here.seg).map((p) => `${p.x} ${p.y}`),
  ];

  const rand = seeded(route.id + "marks");
  const marks: { x: number; y: number; kind: ZoneKind; s: number }[] = [];
  for (const b of bands) {
    const count = Math.round((b.y1 - b.y0) / 14);
    for (let k = 0; k < count; k++) {
      const y = b.y0 + rand() * (Math.min(b.y1, BASE_Y + 50) - b.y0);
      const lx = g.leftX(Math.max(y, TOP_Y));
      const rx = SUMMIT_X + (SUMMIT_X - lx) * 1.0;
      const x = lx + rand() * (rx - lx);
      marks.push({ x, y, kind: b.z.kind, s: 0.7 + rand() * 0.6 });
    }
  }

  // trees on the foothills, kept clear of the mountain's own feet
  const footRand = seeded(route.id + "foot-trees");
  const footTrees: { x: number; y: number; kind: ZoneKind; s: number }[] = [];
  for (let k = 0; k < 90; k++) {
    const x = -1300 + footRand() * 3300;
    if (x > LEFT_FOOT - 60 && x < RIGHT_FOOT + 40) continue;
    const y = BASE_Y - 10 + footRand() * 150;
    footTrees.push({ x, y, kind: "forest", s: 0.8 + footRand() * 0.7 });
  }

  const summit = g.trail[g.trail.length - 1];
  const pick = selected === null ? null : g.trail[selected];

  return (
    <div
      ref={scrollRef}
      className={
        fill
          ? "route-fill fixed inset-0 z-0"
          : "route-window route-scroll overflow-y-auto overscroll-contain"
      }
      style={fill ? undefined : { height: `${Math.round(VIEW_H * scale)}px` }}
      tabIndex={0}
      role="region"
      aria-label="Route map. Scroll or drag to see the whole climb; select a camp for its details."
      onWheel={(e) => {
        stopFollowing();
        if (fill)
          setPan({ y: clampCam(camY + e.deltaY / scale), at: altitude });
      }}
      onTouchStart={stopFollowing}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={onPointerUp}
      onScroll={(e) => setScrollY(e.currentTarget.scrollTop)}
      onKeyDown={(e) => {
        stopFollowing();
        if (e.key === "Escape") setSelected(null);
      }}
    >
      <svg
        viewBox={`${viewX} ${fill ? camY : 0} ${viewW} ${fill ? viewH : WORLD_H}`}
        className={fill ? "block h-full w-full" : "block h-auto w-full"}
        role="img"
        aria-label={label}
        onClick={() => !wasDrag() && setSelected(null)}
      >
        <defs>
          <clipPath id={`face-${route.id}`}>
            <path d={g.face} />
          </clipPath>
          {/* each distant range dissolves into the night below its ridgeline */}
          {[
            [
              "far",
              BASE_Y - 330 - 210,
              BASE_Y - 330 + 300,
              "var(--color-ridge-mid)",
            ],
            [
              "mid",
              BASE_Y - 170 - 150,
              BASE_Y - 170 + 260,
              "var(--color-ridge-far)",
            ],
            ["near", BASE_Y - 30 - 80, BASE_Y - 30 + 200, "#18213a"],
          ].map(([id, y1, y2, c]) => (
            <linearGradient
              key={id}
              id={`haze-${id}-${route.id}`}
              gradientUnits="userSpaceOnUse"
              x1="0"
              x2="0"
              y1={y1}
              y2={y2}
            >
              <stop offset="0" stopColor={c as string} />
              <stop offset="1" stopColor="var(--color-night)" />
            </linearGradient>
          ))}
          <linearGradient
            id={`foothill-${route.id}`}
            gradientUnits="userSpaceOnUse"
            x1="0"
            x2="0"
            y1={BASE_Y - 110}
            y2={WORLD_H + 300}
          >
            <stop offset="0" stopColor="#1a2e2c" />
            <stop offset="1" stopColor="var(--color-night)" />
          </linearGradient>
        </defs>
        {/* no sky box: the mountain stands on the page's own night sky */}
        {zone.kind === "deathzone" &&
          [-260, -120, 80, 160, 260, 610, 660, 540, 820, 960].map((x, i) => (
            <circle
              key={i}
              cx={x}
              cy={30 + ((i * 53) % 120)}
              r={1.6}
              fill="var(--color-ink)"
              opacity="0.7"
            />
          ))}

        {/* the range around the mountain, paler with distance as at dusk:
            far peaks and foothills drift slower than the mountain as you
            scroll, for depth */}
        <path
          d={range(route.id + "far", BASE_Y - 330, 210)}
          fill={`url(#haze-far-${route.id})`}
          transform={`translate(0 ${far})`}
        />
        <path
          d={range(route.id + "mid", BASE_Y - 170, 150)}
          fill={`url(#haze-mid-${route.id})`}
          transform={`translate(0 ${mid})`}
        />
        <path
          d={range(route.id + "near", BASE_Y - 30, 80)}
          fill={`url(#haze-near-${route.id})`}
          transform={`translate(0 ${near})`}
        />
        {/* forested foothills either side, so wide screens show a valley
            rather than a lone mountain */}
        <path
          d={range(route.id + "foot", BASE_Y - 60, 45)}
          fill={`url(#foothill-${route.id})`}
        />
        {footTrees.map((m, i) => (
          <Mark key={i} {...m} color="#2a4c41" />
        ))}

        <g>
          <g clipPath={`url(#face-${route.id})`}>
            {/* highest zone first; each lower zone is laid over it with a
              ragged upper edge, like a real treeline or snowline */}
            {[...bands].reverse().map(({ z, y0 }, k) => (
              <path
                key={z.name}
                d={raggedBand(route.id + k, y0)}
                fill={GROUND[z.kind].fill}
              />
            ))}
            {/* shadow side of the mountain */}
            <path
              d={`M${SUMMIT_X} ${TOP_Y - 4} L${RIGHT_FOOT + 60} ${WORLD_H + 900} L${SUMMIT_X + 60} ${WORLD_H + 900} Z`}
              fill="#000"
              opacity="0.22"
            />
            {marks.map((m, i) => (
              <Mark key={i} {...m} color={GROUND[m.kind].mark} />
            ))}
          </g>

          {/* the trail: walked in sign yellow, still to climb as a faint dashed line */}
          <polyline
            points={ahead.join(" ")}
            fill="none"
            stroke="var(--color-ink)"
            strokeOpacity="0.45"
            strokeWidth="2.5"
            strokeDasharray="2 7"
            strokeLinecap="round"
          />
          <polyline
            points={walked.join(" ")}
            fill="none"
            stroke="var(--color-sign)"
            strokeWidth="3.5"
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          <SummitFlag x={summit.x} y={summit.y} />

          {labelLayout(g, nameSize).map(({ p, tx, ty, anchor }) => {
            const reached = p.alt <= shown + 0.5;
            const isStart = p.i === 0;
            const open = selected === p.i;
            const toggle = () => setSelected(open ? null : p.i);
            return (
              <g
                key={p.i}
                role="button"
                tabIndex={0}
                aria-pressed={open}
                aria-label={`${p.name}, ${p.alt.toLocaleString("en-GB")} metres`}
                className="camp"
                onClick={(e) => {
                  e.stopPropagation();
                  if (!wasDrag()) toggle();
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggle();
                  }
                }}
              >
                {/* a generous invisible target for fingers */}
                <circle
                  cx={p.x}
                  cy={p.y - 4}
                  r={26 / Math.max(scale, 0.6)}
                  fill="transparent"
                />
                {isStart ? (
                  <rect
                    x={p.x - 4}
                    y={p.y - 12}
                    width="8"
                    height="12"
                    fill={reached ? "var(--color-sign)" : "none"}
                    stroke="var(--color-night)"
                    strokeWidth="1.5"
                  />
                ) : (
                  <path
                    d={`M${p.x - 8} ${p.y + 1} L${p.x} ${p.y - 11} L${p.x + 8} ${p.y + 1} Z`}
                    fill={reached ? "var(--color-sign)" : "var(--color-night)"}
                    stroke={
                      open
                        ? "var(--color-sign)"
                        : reached
                          ? "var(--color-night)"
                          : "var(--color-haze)"
                    }
                    strokeWidth={open ? 2.5 : 1.5}
                  />
                )}
                <text
                  x={tx}
                  y={ty}
                  textAnchor={anchor}
                  className="font-sign"
                  fontSize={nameSize}
                  fontWeight="700"
                  fill={
                    open
                      ? "var(--color-sign)"
                      : reached
                        ? "var(--color-ink)"
                        : "var(--color-haze)"
                  }
                  stroke="var(--color-night)"
                  strokeWidth="5"
                  paintOrder="stroke"
                >
                  {p.name}
                  <tspan
                    fontSize={altSize}
                    fontWeight="600"
                    dx="6"
                    fill="var(--color-haze)"
                  >
                    {p.alt.toLocaleString("en-GB")} m
                  </tspan>
                </text>
              </g>
            );
          })}

          <Climber x={here.x} y={here.y} resting={resting} />

          {pick && (
            <CampSign
              route={route}
              camp={pick}
              climber={shown}
              size={nameSize}
              left={viewX + 8}
              right={viewX + viewW - 8}
            />
          )}
        </g>
      </svg>
      {fill && (
        <AltitudeRail
          route={route}
          climber={shown}
          onPick={(alt) => {
            stopFollowing();
            lookAt(alt);
          }}
        />
      )}
    </div>
  );
}

/**
 * The route as an altimeter down the right edge: every camp as a tick at its
 * height, the climber's height marked. Picking a camp pans the mountain to it.
 */
function AltitudeRail({
  route,
  climber,
  onPick,
}: {
  route: Route;
  climber: number;
  onPick: (alt: number) => void;
}) {
  const lo = route.start.alt;
  const hi = summitOf(route).alt;
  const at = (alt: number) => `${(1 - (alt - lo) / (hi - lo)) * 100}%`;
  const stops = [route.start, ...route.stops];
  return (
    <nav
      aria-label="Camps on today's route"
      className="absolute right-3 top-[22%] bottom-[24%] z-20 w-8 sm:right-5"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <span
        className="absolute left-1/2 top-0 bottom-0 w-px -translate-x-1/2 bg-haze/50"
        aria-hidden="true"
      />
      <span
        className="absolute left-1/2 bottom-0 w-[3px] -translate-x-1/2 bg-sign"
        style={{ top: at(climber) }}
        aria-hidden="true"
      />
      {stops.map((s) => {
        const reached = s.alt <= climber + 0.5;
        return (
          <button
            key={s.name}
            type="button"
            onClick={() => onPick(s.alt)}
            title={`${s.name}, ${s.alt.toLocaleString("en-GB")} m`}
            aria-label={`Look at ${s.name}, ${s.alt.toLocaleString("en-GB")} metres`}
            className="group absolute left-1/2 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
            style={{ top: at(s.alt) }}
          >
            <span
              className={`block h-3 w-3 rotate-45 border-2 ${
                reached ? "border-night bg-sign" : "border-haze bg-night"
              } group-hover:border-sign group-focus-visible:border-sign`}
            />
          </button>
        );
      })}
      <span
        className="pointer-events-none absolute right-full mr-2 -translate-y-1/2 whitespace-nowrap bg-sign px-1.5 py-0.5 font-sign text-sm font-bold text-sign-ink"
        style={{ top: at(climber) }}
      >
        You
      </span>
    </nav>
  );
}

/** A distant ridgeline spanning far beyond any screen, filled to the ground. */
function range(seed: string, base: number, amp: number) {
  const rand = seeded(seed);
  const pts: string[] = [];
  let y = base;
  for (let x = -1400; x <= 2100; x += 40) {
    y = Math.max(
      base - amp,
      Math.min(base + amp * 0.3, y + (rand() - 0.5) * amp * 0.55),
    );
    pts.push(`${x} ${y.toFixed(1)}`);
  }
  return `M${pts.join(" L")} L2100 ${WORLD_H + 1400} L-1400 ${WORLD_H + 1400} Z`;
}

/** A small red flag on the top, moving in the wind. */
function SummitFlag({ x, y }: { x: number; y: number }) {
  return (
    <g aria-hidden="true">
      <path
        d={`M${x} ${y - 4} L${x} ${y - 40}`}
        stroke="var(--color-ink)"
        strokeWidth="2"
      />
      <path
        className="summit-flag"
        style={{ transformOrigin: `${x}px ${y - 33}px` }}
        d={`M${x} ${y - 40} L${x + 22} ${y - 34} L${x} ${y - 27} Z`}
        fill="var(--color-flag)"
      />
    </g>
  );
}

/**
 * The sign that opens on a camp: painted like a trail sign, with the camp's
 * height, the terrain there and how it stands against the climber.
 */
function CampSign({
  route,
  camp,
  climber,
  size,
  left,
  right,
}: {
  route: Route;
  camp: { x: number; y: number; alt: number; name: string; i: number };
  climber: number;
  size: number;
  left: number;
  right: number;
}) {
  const diff = Math.round(camp.alt - climber);
  const relation =
    camp.i === 0 && climber <= camp.alt + 0.5
      ? "The trailhead. You start here."
      : Math.abs(diff) < 1
        ? "You're here."
        : diff > 0
          ? `${diff.toLocaleString("en-GB")} m above you.`
          : `Passed, ${(-diff).toLocaleString("en-GB")} m below you.`;
  const lines = [
    `${camp.alt.toLocaleString("en-GB")} m, ${zoneAt(route, camp.alt).name.toLowerCase()}`,
    relation,
  ];
  const small = size * 0.78;
  const w =
    Math.max(
      camp.name.length * size * 0.52,
      ...lines.map((l) => l.length * small * 0.5),
    ) +
    size * 1.2;
  const h = size * 1.25 + small * 2.6 + size * 0.5;
  const x = Math.max(left, Math.min(right - w, camp.x - w / 2));
  const above = camp.y - h - 22 > TOP_Y - 60;
  const y = above ? camp.y - h - 22 : camp.y + 18;
  return (
    <g role="status" aria-live="polite" onClick={(e) => e.stopPropagation()}>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx="3"
        fill="var(--color-sign)"
        stroke="var(--color-night)"
        strokeWidth="2"
      />
      <text
        x={x + size * 0.6}
        y={y + size * 1.15}
        className="font-sign"
        fontSize={size}
        fontWeight="800"
        fill="var(--color-sign-ink)"
      >
        {camp.name}
      </text>
      {lines.map((l, i) => (
        <text
          key={i}
          x={x + size * 0.6}
          y={y + size * 1.15 + small * 1.3 * (i + 1)}
          fontSize={small}
          fontWeight={i === 1 ? 700 : 400}
          fill="var(--color-sign-ink)"
        >
          {l}
        </text>
      ))}
    </g>
  );
}

/** A band filled from a wavy top edge down to the foot of the world. */
function raggedBand(seed: string, y0: number) {
  const rand = seeded(seed);
  const pts: string[] = [];
  for (let x = -100; x <= W + 100; x += 30) {
    pts.push(`${x} ${(y0 + (rand() - 0.5) * 22).toFixed(1)}`);
  }
  return `M${pts.join(" L")} L${W + 100} ${WORLD_H + 900} L-100 ${WORLD_H + 900} Z`;
}

/**
 * Where each camp's label goes: beside its camp, alternating sides with the
 * switchbacks, kept inside the frame, and nudged up when it would sit on top
 * of a label just below it on the same side.
 */
function labelLayout(g: Geometry, size: number) {
  const lastY: Record<string, number> = {};
  return g.trail.map((p) => {
    const isTop = p.i === g.trail.length - 1;
    // rough label width in viewBox units
    const w = p.name.length * size * 0.5 + size * 2.8;
    let onLeft = p.i % 2 === 0;
    if (onLeft && p.x - 16 - w < 6) onLeft = false;
    if (!onLeft && p.x + 16 + w > W - 6) onLeft = true;
    const side = isTop ? "top" : onLeft ? "left" : "right";
    let ty = isTop ? p.y - 50 : p.y + 6;
    const prev = lastY[side];
    if (prev !== undefined && prev - ty < size + 4) ty = prev - size - 4;
    lastY[side] = ty;
    return {
      p,
      ty,
      tx: isTop ? p.x : onLeft ? p.x - 16 : p.x + 16,
      anchor: (isTop ? "middle" : onLeft ? "end" : "start") as
        "middle" | "end" | "start",
    };
  });
}

function Mark({
  x,
  y,
  kind,
  s,
  color,
}: {
  x: number;
  y: number;
  kind: ZoneKind;
  s: number;
  color: string;
}) {
  switch (kind) {
    case "forest":
      return (
        <path
          d={`M${x} ${y - 16 * s} L${x + 6 * s} ${y} L${x - 6 * s} ${y} Z`}
          fill={color}
        />
      );
    case "meadow":
      return (
        <path
          d={`M${x - 5 * s} ${y} L${x - 2 * s} ${y - 6 * s} M${x} ${y} L${x} ${y - 8 * s} M${x + 5 * s} ${y} L${x + 2 * s} ${y - 6 * s}`}
          stroke={color}
          strokeWidth="1.6"
        />
      );
    case "desert":
      return (
        <path
          d={`M${x - 6 * s} ${y} L${x - 2 * s} ${y - 4 * s} L${x + 5 * s} ${y - 3 * s} L${x + 7 * s} ${y} Z`}
          fill={color}
        />
      );
    case "glacier":
      return (
        <path
          d={`M${x - 9 * s} ${y} L${x + 9 * s} ${y - 3 * s}`}
          stroke={color}
          strokeWidth="1.6"
        />
      );
    case "deathzone":
      return (
        <path
          d={`M${x - 7 * s} ${y} L${x} ${y - 5 * s} L${x + 7 * s} ${y} Z`}
          fill={color}
        />
      );
  }
}

function Climber({
  x,
  y,
  resting,
}: {
  x: number;
  y: number;
  resting: boolean;
}) {
  return (
    <g transform={`translate(${x} ${y})`} aria-hidden="true">
      {resting && (
        <g transform="translate(14 0)">
          <path
            d="M0 0 L11 -15 L22 0 Z"
            fill="var(--color-flag)"
            stroke="var(--color-night)"
            strokeWidth="1.5"
          />
          <path
            d="M11 -15 L11 0"
            stroke="var(--color-night)"
            strokeWidth="1.5"
          />
        </g>
      )}
      {/* a walker with a pack and a pole */}
      <g stroke="var(--color-night)" strokeWidth="1.5" strokeLinejoin="round">
        <circle cx="0" cy="-25" r="4.5" fill="var(--color-sign)" />
        <path d="M-3 -20 L3 -20 L4 -8 L-4 -8 Z" fill="var(--color-sign)" />
        <path
          d="M-4 -19 L-9 -17 L-9 -9 L-4 -10 Z"
          fill="var(--color-alpenglow)"
        />
        <path
          d="M-2 -8 L-4 0 M2 -8 L4 0"
          stroke="var(--color-sign)"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path d="M4 -16 L9 -2" stroke="var(--color-ink)" strokeWidth="1.5" />
      </g>
    </g>
  );
}

/** One line for screen readers and the readout under the scene. */
export function describeClimb(route: Route, altitude: number) {
  const camp = campAt(route, altitude);
  return { camp, zone: zoneAt(route, altitude) };
}

/** The SVG's width on screen in CSS pixels, kept current as the layout changes. */
function useRenderedSize(ref: React.RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ width: W, height: VIEW_H });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0) setSize({ width, height: height || VIEW_H });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}
