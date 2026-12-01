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
        Good questions have many right answers: a few obvious, most rare.
      </p>
      <p className="mt-3 max-w-prose text-haze">
        Start with &ldquo;Name a&hellip;&rdquo;. Answers must be checkable:
        countries and cities for Geography, IPL records for Cricket.
      </p>
      <SuggestForm
        packs={Object.entries(PACKS).map(([slug, p]) => ({
          slug,
          name: p.name,
        }))}
      />
      <Link href="/" className="mt-10 inline-block underline">
        Home
      </Link>
    </main>
  );
}
