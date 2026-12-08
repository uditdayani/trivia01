"use client";

import { useState } from "react";

/** Enter a restore code from another device to bring that journey here. */
export function RestoreForm({ hasJourney }: { hasJourney: boolean }) {
  const [code, setCode] = useState("");
  const [state, setState] = useState<
    { kind: "idle" } | { kind: "sending" } | { kind: "error"; message: string }
  >({ kind: "idle" });

  async function restore(e: React.FormEvent) {
    e.preventDefault();
    setState({ kind: "sending" });
    try {
      const res = await fetch("/api/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const json = await res.json();
      if (!res.ok)
        throw new Error(json.error ?? "That didn't work. Try again.");
      window.location.reload();
    } catch (err) {
      setState({
        kind: "error",
        message:
          err instanceof Error ? err.message : "That didn't work. Try again.",
      });
    }
  }

  return (
    <form onSubmit={restore} className="mt-10">
      <label htmlFor="restore" className="font-semibold">
        Have a restore code from another device?
      </label>
      {hasJourney && (
        <p className="text-sm text-haze">
          Using it switches this device to that journey.
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <input
          id="restore"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          maxLength={12}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="ABCD-2345"
          className="w-40 border-0 border-b-2 border-haze/60 bg-transparent px-1 py-2 font-sign text-2xl uppercase tracking-wider outline-none placeholder:text-haze/50 focus:border-sign"
        />
        <button
          type="submit"
          disabled={
            state.kind === "sending" ||
            code.replace(/[^A-Za-z0-9]/g, "").length !== 8
          }
          className="btn btn-sign"
        >
          {state.kind === "sending" ? "Restoring…" : "Restore journey"}
        </button>
      </div>
      <p role="status" className="mt-2 text-flag">
        {state.kind === "error" && state.message}
      </p>
    </form>
  );
}
