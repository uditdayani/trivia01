import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { MountainRange } from "@/components/mountains";
import { SpottingGuide } from "@/components/spotting";
import { PACKS, puzzleDate } from "@/lib/game";
import { routeFor } from "@/lib/routes";

const ROUTE = [
  "Each question appears when you reach it, and its 30-second clock starts straight away.",
  "Type an answer and press Enter. Wrong? Keep guessing until one's right or the clock runs out (10 tries at most). Small spelling slips are fine.",
  "Each day climbs a real mountain route, camp by camp. Every correct answer moves you up it, and the less expected it is for that question, the further you climb.",
  "One climb per pack per day. New questions at midnight UTC.",
];

export default function Home() {
  return (
    <main className="flex-1">
      {/* the range: sky, ridges and the headline, full width */}
      <section className="relative -mt-20 overflow-hidden pt-20">
        <MountainRange className="absolute inset-0 h-full w-full" />
        <div className="relative mx-auto max-w-2xl px-5 pb-40 pt-6 sm:pb-52 sm:pt-12">
          <h1 className="max-w-[12ch] font-sign text-6xl font-bold leading-[0.9] tracking-tight sm:text-8xl">
            Name what nobody else thinks of.
          </h1>
          <p className="mt-5 max-w-md text-lg text-haze">
            Seven questions a day. Obvious answers stay at base camp; the
            unexpected ones reach the summit.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-2xl px-5">
        {/* trail signs on a post */}
        <section
          aria-labelledby="packs"
          className="relative -mt-16 pl-7 sm:-mt-24"
        >
          <h2 id="packs" className="sr-only">
            Choose today&apos;s climb
          </h2>
          <span
            className="absolute bottom-[-2.5rem] left-2 top-0 w-2.5 rounded-sm bg-[#6f5b44]"
            aria-hidden="true"
          />
          <ul className="space-y-3">
            {(Object.keys(PACKS) as (keyof typeof PACKS)[]).map((slug) => (
              <li key={slug}>
                <Link
                  href={`/play/${slug}`}
                  className="trail-sign group flex items-center justify-between gap-4 bg-sign py-3 pl-5 pr-12 text-sign-ink transition-transform hover:translate-x-1.5 focus-visible:translate-x-1.5"
                >
                  <span>
                    <span className="block font-sign text-3xl font-bold leading-tight">
                      {PACKS[slug].name}
                    </span>
                    <span className="block text-sm font-medium opacity-75">
                      {PACKS[slug].blurb}
                    </span>
                    <Suspense fallback={null}>
                      <TodaysRoute pack={slug} />
                    </Suspense>
                  </span>
                  <span className="shrink-0 text-right font-sign text-lg font-semibold leading-tight">
                    7 questions
                    <span className="block text-sm font-medium opacity-75">
                      about 4 min
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="route" className="mt-20">
          <h2 id="route" className="font-sign text-3xl font-bold">
            The route
          </h2>
          <ol className="relative mt-5 space-y-5 border-l-2 border-dashed border-rule pl-7">
            {ROUTE.map((step, i) => (
              <li key={i} className="relative">
                <span
                  className="waymark absolute -left-[2.3rem] top-1 h-5 w-3 rounded-[2px]"
                  aria-hidden="true"
                />
                <span className="font-sign text-lg font-semibold text-ink">
                  Stage {i + 1}.{" "}
                </span>
                <span className="text-haze">{step}</span>
              </li>
            ))}
          </ol>
          <p className="mt-8 text-haze">
            Got a question with lots of right answers?{" "}
            <Link href="/suggest" className="text-ink underline">
              Suggest one
            </Link>{" "}
            and it may turn up on a future climb.
          </p>
        </section>

        <section aria-labelledby="summits" className="mt-20 pb-6">
          <h2 id="summits" className="font-sign text-3xl font-bold">
            What did you spot?
          </h2>
          <p className="mt-2 max-w-prose text-haze">
            Every correct answer is graded like wildlife on a trek: the answer
            everyone gives is a yak, the one almost nobody thinks of is a snow
            leopard. Grades are set for each question before the day starts, so
            your points never change once you&apos;ve answered.
          </p>
          <div className="mt-8">
            <SpottingGuide />
          </div>
        </section>
      </div>
    </main>
  );
}

/** Today's mountain for a pack. Depends on the date, so it renders per request. */
async function TodaysRoute({ pack }: { pack: string }) {
  await connection();
  return (
    <span className="mt-1 block text-sm font-semibold">
      Today: {routeFor(pack, puzzleDate()).title}
    </span>
  );
}
