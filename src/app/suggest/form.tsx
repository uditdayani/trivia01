"use client";

import { useState } from "react";

type State =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "sent" }
  | { kind: "error"; message: string };

const FIELD =
  "w-full border-0 border-b-2 border-haze/60 bg-transparent px-1 py-2.5 text-lg outline-none placeholder:text-haze/80 focus:border-sign";

export function SuggestForm({
  packs,
}: {
  packs: { slug: string; name: string }[];
}) {
  const [pack, setPack] = useState<string>("cricket");
  const [question, setQuestion] = useState("");
  const [answers, setAnswers] = useState("");
  const [credit, setCredit] = useState("");
  const [website, setWebsite] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setState({ kind: "sending" });
    try {
      const res = await fetch("/api/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pack, question, answers, credit, website }),
      });
      const json = res.status === 204 ? {} : await res.json();
      if (!res.ok)
        throw new Error(
          json.error ?? "Your question didn't save. Try again in a moment.",
        );
      setState({ kind: "sent" });
      setQuestion("");
      setAnswers("");
    } catch (err) {
      setState({
        kind: "error",
        message:
          err instanceof Error ? err.message : "Your question didn't save.",
      });
    }
  }

  if (state.kind === "sent") {
    return (
      <div className="mt-8" role="status">
        <p className="font-sign text-3xl font-bold text-sign">Question sent</p>
        <p className="mt-2 text-lg">
          Thanks. It&apos;s in the review pile with the others.
        </p>
        <button
          type="button"
          onClick={() => setState({ kind: "idle" })}
          className="btn btn-snow mt-5"
        >
          Suggest another
        </button>
      </div>
    );
  }

  const tooShort = question.trim().length < 10;

  return (
    <form onSubmit={send} className="mt-8 space-y-7">
      <fieldset>
        <legend className="font-semibold">Which pack is it for?</legend>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
          {packs.map(({ slug, name }) => (
            <label
              key={slug}
              className="flex cursor-pointer items-center gap-2.5 text-lg"
            >
              <input
                type="radio"
                name="pack"
                value={slug}
                checked={pack === slug}
                onChange={() => setPack(slug)}
                className="h-5 w-5 accent-sign"
              />
              {name}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="question" className="font-semibold">
          Your question
        </label>
        <textarea
          id="question"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={200}
          rows={2}
          required
          placeholder={
            pack === "cricket"
              ? "Name a bowler who has dismissed Virat Kohli in the IPL"
              : "Name a country that borders exactly two others"
          }
          className={`${FIELD} mt-1 resize-none`}
        />
        <p className="mt-1 text-right text-sm text-haze tabular-nums">
          {question.length} / 200
        </p>
      </div>

      <div>
        <label htmlFor="answers" className="font-semibold">
          A few right answers{" "}
          <span className="font-normal text-haze">(optional)</span>
        </label>
        <input
          id="answers"
          value={answers}
          onChange={(e) => setAnswers(e.target.value)}
          maxLength={300}
          placeholder="Separate them with commas"
          className={`${FIELD} mt-1`}
        />
        <p className="mt-1 text-sm text-haze">
          Up to five. It helps us check the question works.
        </p>
      </div>

      <div>
        <label htmlFor="credit" className="font-semibold">
          Name to credit{" "}
          <span className="font-normal text-haze">(optional)</span>
        </label>
        <input
          id="credit"
          value={credit}
          onChange={(e) => setCredit(e.target.value)}
          maxLength={40}
          autoComplete="nickname"
          className={`${FIELD} mt-1 max-w-sm`}
        />
        <p className="mt-1 text-sm text-haze">
          If we use your question, we may show this name with it.
        </p>
      </div>

      {/* left empty by people; bots fill it in */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor="website">Website</label>
        <input
          id="website"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <button
          type="submit"
          disabled={state.kind === "sending" || tooShort}
          className="btn btn-sign text-lg"
        >
          {state.kind === "sending" ? "Sending…" : "Send question"}
        </button>
        <p role="status" className="text-flag">
          {state.kind === "error" && state.message}
        </p>
      </div>
    </form>
  );
}
