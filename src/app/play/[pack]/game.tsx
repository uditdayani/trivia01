"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AnswerResult, DayRow, RowStatus } from "@/lib/game";
import { Results } from "./results";
import { ClimbHud } from "./hud";
import { AnimalSticker } from "@/components/stickers";
import { SpottingStrip } from "@/components/spotting";
import { ClimbScene } from "@/components/climb";
import { Clouds, CompassTimer } from "@/components/compass";
import {
  type Route as ClimbRoute,
  altitudeOn,
  campAt,
  formatMetres,
  routeFor,
  summitOf,
  zoneAt,
} from "@/lib/routes";
import { track } from "@/lib/track";
import { formatDate, pointsOf, statLine, tierOf } from "./scoring";

type Phase =
  | "ready"
  | "opening"
  | "question"
  | "checking"
  | "feedback"
  | "finishing"
  | "done"
  | "error";

// long enough to watch the climber move; "Next question" skips it
const DONE: RowStatus[] = ["expired", "answered", "late"];

export function Game({
  pack,
  packName,
  noun,
  date,
  initialRows,
}: {
  pack: string;
  packName: string;
  /** what an answer is: "country", "player" */
  noun: string;
  date: string;
  initialRows: DayRow[];
}) {
  const allDone = initialRows.every((r) => DONE.includes(r.status));
  const [rows, setRows] = useState<DayRow[]>(initialRows);
  const [phase, setPhase] = useState<Phase>(allDone ? "done" : "ready");
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      initialRows.findIndex((r) => !DONE.includes(r.status)),
    ),
  );
  const [input, setInput] = useState("");
  /** 1, or the boost chosen for the open question; kept in a ref for the clock's final submit */
  const [boost, setBoostState] = useState<1 | 2 | 3>(1);
  const boostRef = useRef<1 | 2 | 3>(1);
  const setBoost = useCallback((b: 1 | 2 | 3) => {
    boostRef.current = b;
    setBoostState(b);
  }, []);
  const [remainingMs, setRemainingMs] = useState(0);
  const [error, setError] = useState("");
  const [endedByTime, setEndedByTime] = useState(false);
  const [retry, setRetry] = useState<{
    name: string | null;
    input: string;
    guessesLeft: number;
    /** set when the guess was a surname several players share */
    sameName?: number;
  } | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const deadline = useRef(0);
  const submitting = useRef(false);
  const inputValue = useRef("");
  useEffect(() => {
    inputValue.current = input;
  }, [input]);

  useEffect(() => {
    track("puzzle_view", pack, date, { finished: allDone });
    // once per page load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const row = rows[index];
  const rowNoun = row?.noun ?? noun;
  const answeredCount = rows.filter((r) => DONE.includes(r.status)).length;
  const route = routeFor(pack, date);
  const totalPoints = rows.reduce((sum, r) => sum + pointsOf(r.result), 0);
  const altitude = altitudeOn(route, totalPoints);

  const finish = useCallback(async () => {
    setPhase("finishing");
    try {
      const res = await fetch(`/api/results?pack=${pack}&date=${date}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setRows(json.rows);
      const final = json.rows as DayRow[];
      track("game_finish", pack, date, {
        score: final.reduce((sum, r) => sum + pointsOf(r.result), 0),
        correct: final.filter((r) => r.result?.correct).length,
      });
    } catch {
      // keep the rows we have; points shown are from when each answer was given
    }
    setPhase("done");
  }, [pack, date]);

  const openQuestion = useCallback(
    async (i: number) => {
      const target = rows[i];
      if (!target) return finish();
      setIndex(i);
      setInput("");
      setBoost(1);
      setPhase("opening");
      try {
        const res = await fetch("/api/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pack, date, promptId: target.promptId }),
        });
        const json = await res.json();
        if (!res.ok)
          throw new Error(json.error ?? "Couldn't open the question.");
        setRows((rs) =>
          rs.map((r, j) =>
            j === i ? { ...r, text: json.text, status: "in_progress" } : r,
          ),
        );
        submitting.current = false;
        timeUp.current = false;
        setRetry(null);
        deadline.current = performance.now() + json.remainingMs;
        setRemainingMs(json.remainingMs);
        setPhase("question");
      } catch (e) {
        setError(
          e instanceof Error ? e.message : "Couldn't open the question.",
        );
        setPhase("error");
      }
    },
    [rows, pack, date, finish, setBoost],
  );

  const timeUp = useRef(false);
  const submitRef = useRef<
    ((raw: string, final?: boolean) => Promise<void>) | null
  >(null);

  /** Send a guess. final = the clock ran out, so this guess ends the question. */
  const submit = useCallback(
    async (raw: string, final = false) => {
      if (submitting.current || !row) return;
      const guess = raw.trim();
      if (!guess && !final) return; // ignore Enter on an empty box
      submitting.current = true;
      setPhase("checking");
      let json: {
        status: "answered" | "retry" | "ambiguous" | "late" | "duplicate";
        sameName: number | null;
        input: string;
        name: string | null;
        correct: boolean;
        tier: string | null;
        points: number;
        nAnswer: number | null;
        nCorrect: number | null;
        guessesLeft: number;
        boost: number | null;
      };
      try {
        const res = await fetch("/api/answer", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pack,
            date,
            promptId: row.promptId,
            input: guess,
            final,
            boost: boostRef.current,
          }),
        });
        json = await res.json();
        if (!res.ok)
          throw new Error(
            (json as unknown as { error?: string }).error ??
              "Couldn't check that answer.",
          );
      } catch (e) {
        setError(
          e instanceof Error ? e.message : "Couldn't check that answer.",
        );
        setPhase("error");
        return;
      }

      if (json.status === "ambiguous") {
        // not a wrong guess: keep what they typed so they can add to it
        setRetry({
          name: null,
          input: guess,
          guessesLeft: json.guessesLeft,
          sameName: json.sameName ?? 2,
        });
        submitting.current = false;
        if (timeUp.current || deadline.current - performance.now() <= 0) {
          void submitRef.current?.(guess, true);
        } else {
          setPhase("question");
          requestAnimationFrame(() => inputRef.current?.focus());
        }
        return;
      }

      if (json.status === "retry") {
        setRows((rs) =>
          rs.map((r, j) =>
            j === index ? { ...r, tried: [...r.tried, json.name ?? guess] } : r,
          ),
        );
        setRetry({
          name: json.name,
          input: guess,
          guessesLeft: json.guessesLeft,
        });
        setInput("");
        submitting.current = false;
        if (timeUp.current || deadline.current - performance.now() <= 0) {
          void submitRef.current?.("", true); // time ran out while we were checking
        } else {
          setPhase("question");
        }
        return;
      }

      const result: AnswerResult = {
        input: json.input,
        name: json.name,
        correct: json.correct,
        tier: json.tier,
        points: json.points,
        nAnswer: json.nAnswer,
        nCorrect: json.nCorrect,
        boost: json.boost ?? 1,
      };
      const status: RowStatus = json.status === "late" ? "late" : "answered";
      setRows((rs) =>
        rs.map((r, j) => (j === index ? { ...r, status, result } : r)),
      );
      setRetry(null);
      setEndedByTime(final && !result.correct);
      setPhase("feedback");
    },
    [row, index, pack, date],
  );
  useEffect(() => {
    submitRef.current = submit;
  }, [submit]);

  const next = useCallback(() => {
    const i = rows.findIndex((r, j) => j > index && !DONE.includes(r.status));
    if (i === -1) void finish();
    else void openQuestion(i);
  }, [rows, index, finish, openQuestion]);

  // countdown, driven by the server's remaining time
  useEffect(() => {
    if (phase !== "question" && phase !== "checking") return;
    if (phase === "question") inputRef.current?.focus();
    const id = window.setInterval(() => {
      const left = Math.max(0, deadline.current - performance.now());
      setRemainingMs(left);
      if (left === 0) {
        window.clearInterval(id);
        timeUp.current = true;
        // if a guess is being checked, its reply handles the time-up
        if (phase === "question") void submit(inputValue.current, true);
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [phase, submit]);

  const climbing = !["finishing", "error"].includes(phase);
  useEffect(() => {
    document.documentElement.classList.toggle("climbing", climbing);
    return () => document.documentElement.classList.remove("climbing");
  }, [climbing]);

  if (phase === "done")
    return <Results pack={pack} packName={packName} date={date} rows={rows} />;

  if (phase === "finishing")
    return <p className="text-haze">Adding up your points…</p>;

  if (phase === "error") {
    return (
      <div>
        <h1 className="font-sign text-4xl font-bold">
          Something got in the way
        </h1>
        <p className="mt-3 text-haze">{error}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="btn btn-snow mt-6"
        >
          Reload the puzzle
        </button>
      </div>
    );
  }

  const zone = zoneAt(route, altitude);
  const camp = campAt(route, altitude);
  const sceneLabel = `${route.title}. You are ${
    altitude === camp.alt ? "at" : "above"
  } ${camp.name}, ${formatMetres(altitude)}, in ${zone.name.toLowerCase()}.`;

  if (phase === "ready") {
    const resuming =
      answeredCount > 0 || rows.some((r) => r.status === "in_progress");
    const startButton = (
      <button
        type="button"
        onClick={() => {
          if (!resuming) track("game_start", pack, date);
          void openQuestion(index);
        }}
        className="btn btn-sign w-full py-4 text-xl"
      >
        {resuming ? "Continue the climb" : "Start the climb"}
      </button>
    );
    return (
      <section aria-labelledby="ready-title">
        <ClimbScene
          route={route}
          altitude={altitude}
          label={sceneLabel}
          fill
          shift={0.17}
        />
        <ClimbHud route={route} altitude={altitude} rows={rows} index={-1} />
        <div className="pointer-events-none fixed inset-x-0 top-[7.25rem] z-20 px-4 sm:top-28 lg:inset-x-auto lg:left-8 lg:top-32 lg:w-[27rem] lg:px-0">
          <div className="hud-panel pointer-events-auto mx-auto max-w-xl px-5 py-5 lg:px-7 lg:py-7">
            <p className="text-haze">
              {packName}, {formatDate(date)}
            </p>
            <h1
              id="ready-title"
              className="mt-1 font-sign text-4xl font-bold leading-[0.95] sm:text-5xl"
            >
              {route.title}
            </h1>
            <p className="mt-2 text-haze">
              {route.region}, {formatMetres(route.start.alt)} to{" "}
              {formatMetres(summitOf(route).alt)}
            </p>
            <p className="mt-4 text-lg">
              {resuming
                ? `${answeredCount} of ${rows.length} done. Opened questions keep their clock.`
                : `${rows.length} questions, ${rows[0]?.timeLimitS ?? 30} seconds each. Rarer answers climb higher. Sure of one? Boost it 2× or 3×, once each.`}
            </p>
            <div className="mt-6 hidden lg:block">{startButton}</div>
          </div>
        </div>
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 px-4 pb-4 lg:hidden">
          <div className="pointer-events-auto mx-auto max-w-xl">
            {startButton}
          </div>
        </div>
      </section>
    );
  }

  const limitMs = (row?.timeLimitS ?? 30) * 1000;
  // after answering, the clock holds the time that was left
  const fraction = phase === "opening" ? 1 : remainingMs / limitMs;
  const seconds =
    phase === "opening"
      ? (row?.timeLimitS ?? 30)
      : Math.ceil(remainingMs / 1000);

  const clockRunning = phase === "question" || phase === "checking";
  const resting = phase === "feedback" && !row?.result?.correct;
  const more = rows.some((r, j) => j > index && !DONE.includes(r.status));
  /** the question a boost was already spent on, or -1 */
  const boostUsedOn = (b: number) =>
    rows.findIndex((r, j) => j !== index && r.result?.boost === b);

  return (
    <section aria-labelledby="prompt-text">
      <ClimbScene
        route={route}
        altitude={altitude}
        resting={resting}
        label={sceneLabel}
        fill
      />
      <Clouds fraction={fraction} active={clockRunning} />
      <ClimbHud route={route} altitude={altitude} rows={rows} index={index} />

      <div className="pointer-events-none fixed inset-x-0 top-[7.25rem] z-20 px-4 sm:top-28">
        <div className="hud-panel pointer-events-auto mx-auto max-w-2xl px-5 py-4">
          <h1
            id="prompt-text"
            className="text-2xl font-bold leading-snug sm:text-3xl"
          >
            {phase === "opening" ? (
              <span className="text-haze">…</span>
            ) : (
              row?.text
            )}
          </h1>
          <p className="sr-only" aria-live="polite">
            {phase === "question" && seconds <= 5
              ? `${seconds} seconds left`
              : ""}
          </p>

          <div aria-live="assertive">
            {(phase === "question" || phase === "checking") && (
              <div>
                {retry?.sameName && (
                  <p className="mt-3 text-lg">
                    Which <strong className="text-sign">{retry.input}</strong>?{" "}
                    {retry.sameName}{" "}
                    {rowNoun === "name" ? "people" : `${rowNoun}s`} have that
                    name. Add a first name or initial.
                  </p>
                )}
                {retry && !retry.sameName && (
                  <p className="mt-3 text-lg">
                    {retry.name ? (
                      <>
                        <strong className="text-flag">{retry.name}</strong>{" "}
                        isn&apos;t right.
                      </>
                    ) : (
                      <>
                        Not a {rowNoun} we know:{" "}
                        <strong className="text-flag">“{retry.input}”</strong>.
                      </>
                    )}{" "}
                    Try again.
                    {retry.guessesLeft <= 3 && (
                      <span className="text-haze">
                        {" "}
                        {retry.guessesLeft} left.
                      </span>
                    )}
                  </p>
                )}
                {row && row.tried.length > 0 && (
                  <p className="mt-2 text-haze">
                    Tried{" "}
                    {row.tried.map((t, i) => (
                      <span key={i}>
                        <s className="text-ink decoration-flag decoration-2">
                          {t}
                        </s>
                        {i < row.tried.length - 1 ? ", " : "."}
                      </span>
                    ))}
                  </p>
                )}
                {phase === "checking" && !retry && (
                  <p className="mt-3 text-haze">Checking…</p>
                )}
              </div>
            )}
            {phase === "feedback" && row?.result && (
              <div className="mt-4 border-t border-rule pt-4">
                <Feedback
                  result={row.result}
                  late={row.status === "late"}
                  timeUp={endedByTime}
                  noun={rowNoun}
                  guesses={row.tried.length}
                />
                <ClimbNote
                  route={route}
                  before={altitudeOn(route, totalPoints - pointsOf(row.result))}
                  after={altitude}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 px-4 pb-4">
        <div className="pointer-events-auto mx-auto max-w-2xl">
          {phase === "feedback" ? (
            <button
              type="button"
              onClick={next}
              autoFocus
              className="btn btn-sign w-full py-4 text-xl"
            >
              {more
                ? `Next question (${index + 2} of ${rows.length})`
                : "See results"}
            </button>
          ) : (
            <>
              <div
                className="mb-2 flex items-center justify-end gap-2"
                role="group"
                aria-label="Boost this answer"
              >
                <span className="text-sm text-haze">Sure of it?</span>
                {([2, 3] as const).map((b) => {
                  const usedOn = boostUsedOn(b);
                  const on = boost === b;
                  return (
                    <button
                      key={b}
                      type="button"
                      aria-pressed={on}
                      disabled={usedOn >= 0 || phase !== "question"}
                      title={
                        usedOn >= 0
                          ? `Used on question ${usedOn + 1}`
                          : `Multiply this answer's points by ${b}`
                      }
                      onClick={() => {
                        setBoost(on ? 1 : b);
                        inputRef.current?.focus();
                      }}
                      className={`min-w-12 rounded-[3px] border px-3 py-1.5 font-sign text-lg font-bold leading-none tabular-nums transition-colors ${
                        on
                          ? "border-sign bg-sign text-sign-ink"
                          : usedOn >= 0
                            ? "border-rule bg-night/80 text-haze line-through opacity-60"
                            : "border-haze/60 bg-night/90 text-ink hover:border-sign"
                      }`}
                    >
                      {b}×
                    </button>
                  );
                })}
              </div>
              <form
                className="hud-panel flex items-center gap-3 p-2.5 pl-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (phase === "question") void submit(input);
                }}
              >
                <CompassTimer
                  seconds={seconds}
                  total={row?.timeLimitS ?? 30}
                  fraction={fraction}
                  active={clockRunning}
                />
                <label htmlFor="answer" className="sr-only">
                  Your answer
                </label>
                <input
                  id="answer"
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  disabled={phase !== "question"}
                  autoComplete="off"
                  autoCapitalize="words"
                  spellCheck={false}
                  maxLength={80}
                  placeholder={`Type a ${rowNoun}`}
                  className="min-w-0 flex-1 border-0 border-b-2 border-haze/60 bg-transparent px-1 py-2.5 text-xl outline-none placeholder:text-haze/80 focus:border-sign disabled:opacity-60 sm:text-2xl"
                />
                <button
                  type="submit"
                  disabled={phase !== "question"}
                  className="btn btn-sign"
                >
                  Answer
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function Feedback({
  result,
  late,
  timeUp,
  noun,
  guesses,
}: {
  result: AnswerResult;
  late: boolean;
  timeUp: boolean;
  noun: string;
  /** wrong guesses already made on this question */
  guesses: number;
}) {
  const tier = tierOf(result);
  const prefix = timeUp && result.input ? "Time's up. " : "";
  if (late) {
    return <p className="text-lg text-haze">Too late: time ran out first.</p>;
  }
  if (tier) {
    const stat = statLine(result);
    return (
      <div>
        <div className="flex items-end gap-4">
          <span
            className="font-sign text-6xl font-extrabold leading-[0.8] tabular-nums"
            style={{ color: tier.color }}
          >
            +{pointsOf(result)}
          </span>
          <div className="pb-0.5">
            <p
              className="flex items-center gap-2 font-sign text-2xl font-bold leading-none"
              style={{ color: tier.color }}
            >
              <AnimalSticker animal={tier.animal} className="-my-2 h-12 w-12" />
              {tier.label}
            </p>
            <p className="mt-1.5 text-lg">
              <strong>{result.name}</strong>
              {result.boost > 1 && (
                <span className="ml-2 text-haze">
                  {result.points} × {result.boost}
                </span>
              )}
            </p>
          </div>
        </div>
        <div className="mt-4">
          <SpottingStrip reached={tier} />
        </div>
        {stat && <p className="mt-2 text-sm text-haze">{stat}</p>}
      </div>
    );
  }
  if (result.name) {
    return (
      <p className="text-lg">
        {prefix}
        <strong className="text-flag">{result.name}</strong> isn&apos;t right
        here.
      </p>
    );
  }
  if (!result.input) {
    return (
      <p className="text-lg text-haze">
        {guesses > 0 ? "Time's up. No right answer." : "Time's up."}
      </p>
    );
  }
  return (
    <p className="text-lg">
      {prefix}
      Not a {noun} we know:{" "}
      <strong className="text-flag">“{result.input}”</strong>.
    </p>
  );
}

/** After an answer: how far it carried you, or that you hold where you are. */
function ClimbNote({
  route,
  before,
  after,
}: {
  route: ClimbRoute;
  before: number;
  after: number;
}) {
  if (after <= before) {
    return <p className="mt-3 text-haze">You camp at {formatMetres(after)}.</p>;
  }
  const passed = route.stops.filter((s) => s.alt > before && s.alt <= after);
  const names = passed.map((s) => s.name);
  const list =
    names.length <= 1
      ? names[0]
      : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return (
    <p className="mt-3 text-haze">
      Up {formatMetres(after - before)}
      {list ? `, past ${list}` : ""}.
    </p>
  );
}
