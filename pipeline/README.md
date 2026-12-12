# Data pipeline

Builds pack content and writes SQL you run in the Supabase SQL editor.

| Step | Command | Output |
| --- | --- | --- |
| Refresh raw data (optional) | `python pipeline/refresh_sources.py` | `pipeline/data/*.json` |
| Refresh city data (optional) | `python pipeline/refresh_cities.py` | `pipeline/data/cities.json`, `pipeline/data/top_places.json` |
| Build Geography | `python pipeline/build_geography.py` | `supabase/data/geography.sql`, `pipeline/out/geography_prompts.md` |
| Build मेरा भारत (Mera Bharat) | `python pipeline/build_mera_bharat.py` | `supabase/data/mera_bharat.sql`, `pipeline/out/mera_bharat_prompts.md` |
| Refresh IPL data (after a season) | `python pipeline/refresh_cricket.py` | `pipeline/data/ipl_json.zip` |
| Build Cricket (IPL) | `python pipeline/build_cricket.py` | `supabase/data/cricket.sql`, `pipeline/out/cricket_prompts.md`, `pipeline/out/cricket_tiers_review.csv` |
| Check tiers | `python pipeline/simulate_players.py` | `pipeline/out/simulation.md` |
| Review tiers | open `pipeline/out/geography_tiers_review.csv` in Excel | one row per question and answer |
| Recalibrate tiers from real plays | `python pipeline/calibration_report.py` | `pipeline/out/calibration_review.md`, `pipeline/out/calibration_review.csv` |
| Apply the changes you marked | `python pipeline/calibration_report.py --apply` | edits `pipeline/data/<pack>_tiers.json`; then rebuild and reload |

Python 3.10+. `pip install -r pipeline/requirements.txt` (wordfreq).

## Rules

- Countries in scope: 193 UN members + Vatican City + Palestine (195).
- A prompt needs at least 10 correct answers, otherwise it's dropped.
- A question removed from the build is **retired**, not deleted: past results keep it,
  but the scheduler never picks it again. Each day's 7 questions run easiest first
  (most possible answers) to hardest.
- Accepted spellings live on the country, not the prompt, so "Nigeria" on a
  "landlocked" prompt is recognised as a real country that doesn't fit.
- Name-based prompts ("starts with C") accept any common English name:
  Cote d'Ivoire counts for C, Turkey for T.
- **Players see tiers as animals**, by how rarely you'd spot one on a trek:
  Yak (Wycheproof, 20), Mountain goat (Fuji, 40), Bear (Mont Blanc, 55), Musk
  deer (Kilimanjaro, 70), Red panda (Aconcagua, 85), Snow leopard (Everest, 100).
  The pipeline, tier files and database keep the mountain names as ids; the
  animal names and stickers live only in the app (`src/lib/tiers.ts`).
- **Points are fixed per question, before anyone plays.** `data/geography_tiers.json`
  lists, for every question, which answers players are expected to say (Wycheproof)
  through to correct-but-unexpected answers (Everest). The same country scores
  differently by question: France is Wycheproof for "uses the euro" but Everest for
  "borders 6+ countries". Answers not listed are Aconcagua. Predictable "clever"
  picks (Vatican City, Andorra, Liechtenstein) are rated as such, so they're never
  an easy 100. The file was drafted with an AI model and is meant to be reviewed:
  edit it, rerun the build, and check `out/geography_tiers_review.csv`.
- The build refuses a tiers file with a misspelt or wrong country, a country listed
  twice, a question with no obvious answer, or a question without 1 to 3 Everest answers.
- **City questions** (in `cities.py`) are mixed into the same Geography days.
  City names come from GeoNames; `cities.py` holds the hand fixes: old and local
  names players type (Bombay, Kiev, Saigon), boroughs that GeoNames lists as separate places, bad population
  figures, and capitals GeoNames lacks. The build stops if a hand fix names a
  city that isn't in the data. Population questions use city-limits figures, so
  thresholds are kept to where those figures are reliable (no China question).
  A country typed into a city question is rejected, and the other way round.
- Real player data never changes points during a day. It can be used later to
  adjust `OVERRIDES` or the tier gaps before a question is reused.

## Sources and licences

- Country data: [mledoze/countries](https://github.com/mledoze/countries) via the
  `world-countries` npm package, ODbL 1.0. Attribution is shown in the app footer.
- City data: [GeoNames](https://www.geonames.org) via the `all-the-cities` npm
  package, CC BY 4.0. Attribution is shown in the app footer.
- Tie-break familiarity: [wordfreq](https://github.com/rspeer/wordfreq) by Robyn Speer,
  code Apache-2.0, data CC BY-SA 4.0.

## Tests

`supabase/tests/match_answer_test.sql` checks typos, alternative names and
wrong-country cases against the loaded data; `city_names_test.sql` does the
same for city questions (old names, shared names like San Jose, typos, and a
country typed into a city question). Run it in the SQL editor; it ends
with "all N cases passed" or stops at the first failure.

## Cricket (IPL)

- Every answer list is computed from Cricsheet ball-by-ball data for every IPL
  match (2008 to the 2026 final), so it is exact as of the date on each question.
  Super overs are left out, as in official stats. Checked against known records:
  every Orange and Purple Cap winner, every champion, and career figures such as
  Gayle's 357 sixes and Mishra's 3 hat-tricks.
- Questions live in `cricket_prompts.py`. A question needs at least 10 answers.
- Tiers: a baseline from how prominent each answer is for that question
  (centuries for the century question, times dismissing Kohli for the Kohli one),
  plus `data/cricket_tiers.json`, which names each question's Everest answers
  (correct but logically unexpected) and any overrides.
- Names: players type "Virat Kohli", Cricsheet says "V Kohli". Matching handles
  first names (initials + surname), a surname alone when one player clearly owns
  it ("Kohli" yes, "Sharma" no: Rohit and Sandeep both have long careers), typos
  ("Virat Kholi"), and nicknames from `data/cricket_aliases.json` ("Mahi", "Bhuvi").
  Tests: `supabase/tests/cricket_names_test.sql`.
- Sources: IPL data from [Cricsheet](https://cricsheet.org) (ODC Attribution), via the
  [ritesh-ojha/IPL-DATASET](https://github.com/ritesh-ojha/IPL-DATASET) mirror (MIT).

## मेरा भारत (Mera Bharat)

- Indian general knowledge: states and UTs, capitals, cities, rivers, UNESCO
  sites, languages, and people (Bharat Ratna, Prime Ministers, Olympic medallists).
- The facts are hand-curated official lists in `mera_bharat_data.py`, each with
  the date it's true to, because the build machine can't reach Wikidata. Review
  them before a reload; add a new Bharat Ratna or UNESCO site there and rebuild.
  The build checks the list sizes (36 states and UTs, 44 UNESCO sites, 22
  scheduled languages, 53 Bharat Ratna recipients, 15 Prime Ministers).
- Cities come from GeoNames as for Geography, plus small capitals it lacks.
- Real but wrong answers are kept on purpose (Mahatma Gandhi, Milkha Singh,
  the Golden Temple, English), so a common wrong guess is shown as wrong, not unknown.
- Tiers: `data/mera-bharat_tiers.json`. Tests: `supabase/tests/mera_bharat_test.sql`.
- **From Wikidata** (CC0): films (Filmfare and National Award winners, and the
  films of Shah Rukh Khan, Aamir Khan, Amitabh Bachchan and Rajinikanth).
  `python pipeline/refresh_wikidata.py` saves each list to `data/wikidata/`, so
  builds don't need the network; it uses Wikidata's regular API and waits when
  asked, so a run can take several minutes. National parks, tiger reserves,
  Param Vir Chakra, Presidents, Phalke and Jnanpith are set up but not fetched
  yet: run the script again and rebuild. Each list must fall in an expected size
  range (`WIKIDATA_QUESTIONS` in `mera_bharat_data.py`) or its question is skipped.
- **Cities by state** come from GeoNames' regions, with suburbs and block-level
  population figures left out, and current official names (Kalaburagi, Ayodhya).
- **Long lists are tiered automatically** by fame (Wikipedia coverage for films,
  population for cities), then the tiers file adds hand picks: every question's
  snow leopards are chosen by hand.

## Recalibrating tiers

Points are fixed before a question is played and never change for that day.
Once a question has 100 correct answers, `calibration_report.py` compares each
answer's planned tier with how often players really gave it (20%+ Wycheproof,
10-20% Fuji, 5-10% Mont Blanc, 2-5% Kilimanjaro, under 2% Aconcagua; Everest
stays a deliberate pick). It reads the `tier_calibration` and
`calibration_summary` views, which you can also open in Supabase.

Changes of two or more tiers come pre-marked `yes` in the CSV; one-step
changes and common Everest picks are left for you. After `--apply`, rebuild the
pack and run its SQL. The reload skips any question that's in yesterday's,
today's or tomorrow's puzzle and lists them, so nobody's points change
mid-day; reload again later to update those. Past results keep the points they
scored.
