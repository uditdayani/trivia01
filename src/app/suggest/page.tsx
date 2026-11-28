import type { Metadata } from "next";
import Link from "next/link";
import { PACKS } from "@/lib/game";
import { SuggestForm } from "./form";

export const metadata: Metadata = {
  title: "Suggest a question, TriviaSummit",
};

export default function SuggestPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-5 pb-12 pt-8">
      <h1 className="font-sign text-5xl font-bold leading-[0.95] sm:text-6xl">
        Suggest a question
      </h1>
      <p className="mt-4 max-w-prose text-lg text-haze">
        The best questions have plenty of right answers: a few everyone thinks
        of, and many that hardly anyone does. Send one in and it may turn up on
        a future climb.
      </p>
      <p className="mt-3 max-w-prose text-haze">
        Start it with &ldquo;Name a&hellip;&rdquo;, and make every right answer
        something we can check. Cricket questions use IPL records from 2008 on;
        geography questions use the 195 countries.
      </p>
      <SuggestForm
        packs={Object.entries(PACKS).map(([slug, p]) => ({
          slug,
          name: p.name,
        }))}
      />
      <Link href="/" className="mt-10 inline-block underline">
        Back to the start
      </Link>
    </main>
  );
}
