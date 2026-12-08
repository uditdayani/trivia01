"""Build the Geography pack: countries, their accepted spellings, prompts and answers.

Reads  pipeline/data/countries.json (familiarity from wordfreq, see familiarity.py)
Writes supabase/data/geography.sql   (run it in the Supabase SQL editor; safe to re-run)
       pipeline/out/geography_prompts.md  (human-readable review of every prompt)

Run:  python pipeline/build_geography.py
"""

from __future__ import annotations

import json
import unicodedata
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

from familiarity import familiarity
from tiers import assign_tiers, load_ratings

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "pipeline" / "data"
SQL_OUT = ROOT / "supabase" / "data" / "geography.sql"
MD_OUT = ROOT / "pipeline" / "out" / "geography_prompts.md"

MIN_ANSWERS = 10  # a prompt needs room for rarity to spread
PACK = "geography"

# Countries in scope: UN members plus the two UN observer states.
OBSERVERS = {"VAT", "PSE"}

# Well-known English names that the data doesn't carry. Also used by name-based
# prompts ("starts with C" accepts Cote d'Ivoire as well as Ivory Coast).
ENGLISH_ALT_NAMES: dict[str, list[str]] = {
    "CIV": ["Cote d'Ivoire"],
    "TUR": ["Turkey"],
    "CZE": ["Czech Republic"],
    "MMR": ["Burma"],
    "TLS": ["East Timor"],
    "CPV": ["Cabo Verde"],
    "SWZ": ["Swaziland"],
    # "Congo" and "Korea" go on both countries; matching prefers whichever answers the prompt
    "COD": ["Democratic Republic of the Congo", "Congo-Kinshasa", "Congo"],
    "COG": ["Congo-Brazzaville", "Congo"],
    "VAT": ["Holy See", "Vatican"],
    "MKD": ["Macedonia"],
    "NLD": ["Holland"],
    "GBR": ["Great Britain", "Britain"],
    "USA": ["America", "United States of America"],
    "ARE": ["Emirates"],
    "PRK": ["DPRK", "Korea"],
    "KOR": ["Republic of Korea", "Korea"],
    "FSM": ["Federated States of Micronesia"],
    "STP": ["Sao Tome"],
    "VCT": ["St Vincent", "Saint Vincent"],
    "KNA": ["St Kitts", "Saint Kitts", "St Kitts and Nevis"],
    "LCA": ["St Lucia"],
    "BIH": ["Bosnia"],
    "TTO": ["Trinidad"],
    "ATG": ["Antigua"],
    "GNB": ["Guinea Bissau"],
    "PNG": ["Papua"],
    "LAO": ["Lao"],
    "BRN": ["Brunei Darussalam"],
    "RUS": ["Russian Federation"],
    "SYR": ["Syrian Arab Republic"],
}

# Aliases from the data that are too ambiguous or misleading to accept.
BLOCKED_ALIASES = {"guinea republic", "car", "us", "uk"}
# ...but these short forms are fine and common:
EXTRA_SHORT = {"USA": ["USA", "US"], "GBR": ["UK"], "ARE": ["UAE"], "COD": ["DRC"]}


def strip_accents(s: str) -> str:
    return "".join(ch for ch in unicodedata.normalize("NFKD", s) if not unicodedata.combining(ch))


def norm(s: str) -> str:
    """Mirror of normalize_answer() in SQL, used only for dedupe here."""
    s = strip_accents(s).lower()
    s = "".join(ch if ch.isalnum() and ch.isascii() else " " for ch in s)
    s = " ".join(s.split())
    return s[4:] if s.startswith("the ") else s


def is_latin(s: str) -> bool:
    return all(ord(ch) < 0x250 or not ch.isalpha() for ch in s)


@dataclass
class Country:
    code: str
    name: str
    raw: dict

    @property
    def english_names(self) -> list[str]:
        return [self.name, *ENGLISH_ALT_NAMES.get(self.code, [])]

    def any_name(self, test: Callable[[str], bool]) -> bool:
        return any(test(norm(n)) for n in self.english_names)

    @property
    def borders(self) -> list[str]:
        return self.raw.get("borders", [])

    @property
    def capital(self) -> str:
        return (self.raw.get("capital") or [""])[0]

    @property
    def currency_names(self) -> list[str]:
        return [c["name"].lower() for c in self.raw.get("currencies", {}).values()]

    @property
    def languages(self) -> list[str]:
        return list(self.raw.get("languages", {}).values())


# Pairs the source lists as neighbours that share no land border (only sea).
NOT_LAND_BORDERS = {frozenset({"IND", "LKA"})}


def load() -> list[Country]:
    raw = json.loads((DATA / "countries.json").read_text(encoding="utf-8"))
    chosen = [c for c in raw if c.get("unMember") or c["cca3"] in OBSERVERS]
    codes = {c["cca3"] for c in chosen}
    out = []
    for c in chosen:
        c = dict(c)
        c["borders"] = [
            b for b in c.get("borders", [])
            if b in codes  # drop non-sovereign neighbours
            and frozenset({c["cca3"], b}) not in NOT_LAND_BORDERS
        ]
        out.append(Country(c["cca3"], c["name"]["common"], c))
    return sorted(out, key=lambda c: c.name)


def aliases_for(c: Country) -> list[str]:
    names = [c.name, c.raw["name"]["official"], *ENGLISH_ALT_NAMES.get(c.code, [])]
    names += [a for a in c.raw.get("altSpellings", []) if len(a) > 3]
    for native in c.raw["name"].get("native", {}).values():
        for key in ("common", "official"):
            if is_latin(native[key]) and len(native[key]) > 3:
                names.append(native[key])
    seen, out = set(), []
    for n in names:
        k = norm(n)
        if k and k not in seen and k not in BLOCKED_ALIASES:
            seen.add(k)
            out.append(n)
    # hand-picked short forms are allowed even if a generic block list would catch them
    for n in EXTRA_SHORT.get(c.code, []):
        if norm(n) not in seen:
            seen.add(norm(n))
            out.append(n)
    return out


@dataclass
class PromptDef:
    slug: str
    theme: str
    text: str
    test: Callable[[Country], bool]


def build_prompts(countries: list[Country]) -> list[PromptDef]:
    by_code = {c.code: c for c in countries}
    P: list[PromptDef] = []

    def add(slug, theme, text, test):
        P.append(PromptDef(slug, theme, text, test))

    # physical
    add("landlocked", "physical", "Name a landlocked country", lambda c: c.raw.get("landlocked", False))
    add("no-land-borders", "physical", "Name a country with no land borders", lambda c: not c.borders)
    add("area-over-1m", "physical", "Name a country larger than 1,000,000 km²", lambda c: c.raw.get("area", 0) > 1_000_000)
    add("area-under-1k", "physical", "Name a country smaller than 1,000 km²", lambda c: c.raw.get("area", 0) < 1_000)

    # region
    regions = [
        ("africa", "Name a country in Africa", lambda c: c.raw["region"] == "Africa"),
        ("asia", "Name a country in Asia", lambda c: c.raw["region"] == "Asia"),
        ("europe", "Name a country in Europe", lambda c: c.raw["region"] == "Europe"),
        ("oceania", "Name a country in Oceania", lambda c: c.raw["region"] == "Oceania"),
        ("south-america", "Name a country in South America", lambda c: c.raw.get("subregion") == "South America"),
        ("north-central-america", "Name a country in North or Central America, or the Caribbean",
         lambda c: c.raw.get("subregion") in ("North America", "Central America", "Caribbean")),
        ("caribbean", "Name a country in the Caribbean", lambda c: c.raw.get("subregion") == "Caribbean"),
        ("west-africa", "Name a country in West Africa", lambda c: c.raw.get("subregion") == "Western Africa"),
        ("east-africa", "Name a country in East Africa", lambda c: c.raw.get("subregion") == "Eastern Africa"),
        ("central-africa", "Name a country in Central Africa", lambda c: c.raw.get("subregion") == "Middle Africa"),
        ("western-asia", "Name a country in Western Asia (Middle East and Caucasus)", lambda c: c.raw.get("subregion") == "Western Asia"),
        ("southeast-asia", "Name a country in Southeast Asia", lambda c: c.raw.get("subregion") == "South-Eastern Asia"),
        ("northern-europe", "Name a country in Northern Europe", lambda c: c.raw.get("subregion") == "Northern Europe"),
    ]
    for slug, text, test in regions:
        add(f"region-{slug}", "region", text, test)

    # borders
    add("borders-china", "borders", "Name a country that borders China or India",
        lambda c: "CHN" in c.borders or "IND" in c.borders)
    add("borders-russia", "borders", "Name a country that borders Russia", lambda c: "RUS" in c.borders)
    add("borders-germany-france", "borders", "Name a country that borders Germany or France",
        lambda c: "DEU" in c.borders or "FRA" in c.borders)
    add("borders-6-plus", "borders", "Name a country that borders at least 6 other countries", lambda c: len(c.borders) >= 6)
    add("borders-exactly-1", "borders", "Name a country that borders exactly one other country", lambda c: len(c.borders) == 1)

    # language (official languages)
    for lang in ("English", "French", "Arabic", "Spanish", "Portuguese"):
        add(f"language-{lang.lower()}", "language", f"Name a country where {lang} is an official language",
            lambda c, lang=lang: lang in c.languages)

    # currency
    add("currency-euro", "currency", "Name a country that uses the euro", lambda c: any(n == "euro" for n in c.currency_names))
    add("currency-dollar", "currency", "Name a country whose currency is called a dollar",
        lambda c: any("dollar" in n for n in c.currency_names))
    add("currency-franc", "currency", "Name a country whose currency is called a franc",
        lambda c: any("franc" in n for n in c.currency_names))

    # letters (country names; any common English name counts)
    for letter in "SMBCAGNTP":
        add(f"starts-{letter.lower()}", "letters", f"Name a country that starts with {letter}",
            lambda c, l=letter.lower(): c.any_name(lambda n: n.startswith(l)))
    add("ends-ia", "letters", "Name a country whose name ends in -ia", lambda c: c.any_name(lambda n: n.endswith("ia")))
    add("two-words", "letters", "Name a country with two or more words in its name",
        lambda c: " " in norm(c.name))
    add("contains-z", "letters", "Name a country with a Z in its name", lambda c: c.any_name(lambda n: "z" in n))
    add("contains-k", "letters", "Name a country with a K in its name", lambda c: c.any_name(lambda n: "k" in n))
    add("same-first-last", "letters", "Name a country whose name starts and ends with the same letter",
        lambda c: c.any_name(lambda n: n.replace(" ", "")[0] == n.replace(" ", "")[-1]))
    add("five-letters-or-fewer", "letters", "Name a country with 5 letters or fewer in its name",
        lambda c: c.any_name(lambda n: len(n.replace(" ", "")) <= 5))

    # capitals
    # letters with 16+ answers stand alone; rarer pairs are merged so each has 20+
    for letters in ["B", "M", "S", "A", "P", "KL", "NT"]:
        slug = "capital-starts-" + "-or-".join(letters.lower())
        text = "Name a country whose capital starts with " + " or ".join(letters)
        add(slug, "capital", text, lambda c, ls=letters.lower(): norm(c.capital)[:1] in ls)

    _ = by_code
    return P


def popularity(c: Country) -> float:
    """How familiar the name is (Zipf scale, roughly 2 to 5.3). See familiarity.py."""
    return round(familiarity(c.name, c.english_names), 3)


RATINGS = load_ratings(PACK)


def tiers_for(p: "PromptDef", answers: list["Country"]) -> dict[str, tuple[str, int]]:
    if p.slug not in RATINGS:
        raise SystemExit(f"pipeline/data/{PACK}_tiers.json has no entry for '{p.slug}'. Add one before building.")
    return assign_tiers(RATINGS[p.slug], [c.name for c in answers], p.slug)


def city_tiers_for(cp) -> dict[str, tuple[str, int]]:
    if cp.slug not in RATINGS:
        raise SystemExit(f"pipeline/data/{PACK}_tiers.json has no entry for '{cp.slug}'. Add one before building.")
    return assign_tiers(RATINGS[cp.slug], [c.name for c in cp.answers], cp.slug)


def difficulty(n_answers: int) -> int:
    return 1 if n_answers >= 40 else 2 if n_answers >= 25 else 3 if n_answers >= 15 else 4


def q(s: str) -> str:
    return "'" + s.replace("'", "''") + "'"


def city_popularity(c) -> float:
    # unfamiliar names score 0 in wordfreq; the database needs a positive value
    return max(0.1, round(familiarity(c.name.split(", ")[0], [a for a in c.aliases if a.isascii()] or [c.name]), 3))


def main() -> None:
    from cities import build_city_prompts, load_cities  # cities.py imports from this module

    countries = load()
    prompts = build_prompts(countries)
    cities = load_cities(countries)

    kept, dropped = [], []
    for p in prompts:
        answers = [c for c in countries if p.test(c)]
        (kept if len(answers) >= MIN_ANSWERS else dropped).append((p, answers))
    city_kept, city_dropped = [], []
    for cp in build_city_prompts(countries, cities):
        (city_kept if len(cp.answers) >= MIN_ANSWERS else city_dropped).append(cp)
    dropped += [(cp, cp.answers) for cp in city_dropped]

    # ---------- SQL ----------
    L: list[str] = []
    L.append("-- Generated by pipeline/build_geography.py. Do not edit by hand.")
    L.append("-- Country data: mledoze/countries (world-countries npm), ODbL 1.0.")
    L.append("-- City data: GeoNames (geonames.org), CC BY 4.0, via all-the-cities.")
    L.append("begin;")
    L.append(f"insert into packs (slug, name) values ({q(PACK)}, 'Geography') on conflict (slug) do nothing;")
    L.append("")
    L.append("insert into entities (pack_id, slug, canonical_name, popularity, kind)")
    L.append(f"select p.id, v.slug, v.name, v.pop, v.kind from packs p, (values")
    L.append(",\n".join(
        [f"  ({q(c.code.lower())}, {q(c.name)}, {popularity(c)}, 'country')" for c in countries]
        + [f"  ({q(c.slug)}, {q(c.name)}, {city_popularity(c)}, 'city')" for c in cities]))
    L.append(f") as v(slug, name, pop, kind) where p.slug = {q(PACK)}")
    L.append("on conflict (pack_id, slug) do update set canonical_name = excluded.canonical_name,")
    L.append("  popularity = excluded.popularity, kind = excluded.kind;")
    L.append("")
    L.append("delete from entity_aliases where entity_id in (")
    L.append(f"  select e.id from entities e join packs p on p.id = e.pack_id where p.slug = {q(PACK)});")
    L.append("insert into entity_aliases (entity_id, alias_normalized)")
    L.append("select distinct e.id, normalize_answer(v.alias) from (values")
    L.append(",\n".join(
        [f"  ({q(c.code.lower())}, {q(a)})" for c in countries for a in aliases_for(c)]
        + [f"  ({q(c.slug)}, {q(a)})" for c in cities for a in c.aliases]))
    L.append(f") as v(slug, alias) join entities e on e.slug = v.slug join packs p on p.id = e.pack_id and p.slug = {q(PACK)}")
    L.append("where normalize_answer(v.alias) <> '' on conflict do nothing;")
    L.append("")
    L.append("insert into prompts (pack_id, slug, theme, text, difficulty, time_limit_s, answer_kind)")
    L.append("select p.id, v.slug, v.theme, v.text, v.difficulty, 30, v.kind from packs p, (values")
    L.append(",\n".join(
        [f"  ({q(p.slug)}, {q(p.theme)}, {q(p.text)}, {difficulty(len(a))}, 'country')" for p, a in kept]
        + [f"  ({q(cp.slug)}, {q(cp.theme)}, {q(cp.text)}, {difficulty(len(cp.answers))}, 'city')" for cp in city_kept]))
    L.append(f") as v(slug, theme, text, difficulty, kind) where p.slug = {q(PACK)}")
    L.append("on conflict (slug) do update set theme = excluded.theme, text = excluded.text,")
    L.append("  difficulty = excluded.difficulty, answer_kind = excluded.answer_kind;")
    L.append("-- questions no longer built are retired: kept for past results, never scheduled again")
    live = ", ".join(q(s) for s in [p.slug for p, _ in kept] + [cp.slug for cp in city_kept])
    L.append(f"update prompts set retired = (slug not in ({live}))")
    L.append(f"where pack_id = (select id from packs where slug = {q(PACK)});")
    L.append("")
    L.append("create temp table _new_answers (prompt_slug text, entity_slug text, w real, tier text, points smallint) on commit drop;")
    L.append("insert into _new_answers values")
    rows = []
    for p, a in kept:
        tiers = tiers_for(p, a)
        rows += [f"  ({q(p.slug)}, {q(c.code.lower())}, {popularity(c)}, {q(tiers[c.name][0])}, {tiers[c.name][1]})" for c in a]
    for cp in city_kept:
        tiers = city_tiers_for(cp)
        rows += [f"  ({q(cp.slug)}, {q(c.slug)}, {city_popularity(c)}, {q(tiers[c.name][0])}, {tiers[c.name][1]})"
                 for c in cp.answers]
    L.append(",\n".join(rows) + ";")
    L.append("insert into answers (prompt_id, entity_id, seed_weight, tier, points)")
    L.append("select pr.id, e.id, n.w, n.tier, n.points from _new_answers n")
    L.append("join prompts pr on pr.slug = n.prompt_slug")
    L.append(f"join entities e on e.slug = n.entity_slug join packs p on p.id = e.pack_id and p.slug = {q(PACK)}")
    L.append("-- questions someone could be playing right now keep today's answers and points")
    L.append("where not prompt_in_play(pr.id)")
    L.append("on conflict (prompt_id, entity_id) do update")
    L.append("  set seed_weight = excluded.seed_weight, tier = excluded.tier, points = excluded.points;")
    L.append("-- remove answers that no longer qualify (unless a player already gave them)")
    L.append("delete from answers a using prompts pr, entities e")
    L.append("where a.prompt_id = pr.id and a.entity_id = e.id")
    L.append(f"  and pr.pack_id = (select id from packs where slug = {q(PACK)})")
    L.append("  and not exists (select 1 from _new_answers n where n.prompt_slug = pr.slug and n.entity_slug = e.slug)")
    L.append("  and not exists (select 1 from submissions s where s.answer_id = a.id)")
    L.append("  and not prompt_in_play(pr.id);")
    L.append("commit;")
    L.append("-- questions left as they were because they're in play; reload again in two days to update them")
    L.append("select pr.slug as unchanged_while_in_play from prompts pr")
    L.append(f"join packs p on p.id = pr.pack_id and p.slug = {q(PACK)}")
    L.append("where prompt_in_play(pr.id) order by 1;")
    L.append("-- re-plan the days after today so new questions join the rotation")
    L.append(f"select reschedule_future({q(PACK)}) as days_replanned;")
    SQL_OUT.parent.mkdir(parents=True, exist_ok=True)
    SQL_OUT.write_text("\n".join(L) + "\n", encoding="utf-8")

    # ---------- review report ----------
    M = ["# Geography prompts (generated)", "",
         f"{len(countries)} countries, {sum(len(aliases_for(c)) for c in countries)} accepted spellings, "
         f"{len(kept)} prompts kept, {len(dropped)} dropped (< {MIN_ANSWERS} answers).", ""]
    M.append("| Theme | Prompt | Answers | Wycheproof (20) | Everest (100) |")
    M.append("| --- | --- | --- | --- | --- |")
    for p, a in sorted(kept, key=lambda t: (t[0].theme, t[0].slug)):
        tiers = tiers_for(p, a)
        obvious = [c.name for c in a if tiers[c.name][0] == "Wycheproof"]
        rarest = [c.name for c in a if tiers[c.name][0] == "Everest"]
        M.append(f"| {p.theme} | {p.text} | {len(a)} | {', '.join(obvious)} | {', '.join(rarest)} |")
    M += ["", "## City questions", "", "| Theme | Prompt | Answers | Wycheproof (20) | Everest (100) |", "| --- | --- | --- | --- | --- |"]
    for cp in city_kept:
        tiers = city_tiers_for(cp)
        obvious = [c.name for c in cp.answers if tiers[c.name][0] == "Wycheproof"]
        rarest = [c.name for c in cp.answers if tiers[c.name][0] == "Everest"]
        M.append(f"| {cp.theme} | {cp.text} | {len(cp.answers)} | {', '.join(obvious)} | {', '.join(rarest)} |")
    if dropped:
        M += ["", "## Dropped", ""] + [f"- {p.text} ({len(a)} answers)" for p, a in dropped]
    M += ["", "## Full answer lists", ""]
    for p, a in kept:
        tiers = tiers_for(p, a)
        ranked = sorted(a, key=lambda c: (tiers[c.name][1], -popularity(c)))
        M.append(f"**{p.text}** ({len(a)}): " + ", ".join(f"{c.name} ({tiers[c.name][1]})" for c in ranked))
        M.append("")
    for cp in city_kept:
        tiers = city_tiers_for(cp)
        ranked = sorted(cp.answers, key=lambda c: (tiers[c.name][1], -city_popularity(c)))
        M.append(f"**{cp.text}** ({len(cp.answers)}): " + ", ".join(f"{c.name} ({tiers[c.name][1]})" for c in ranked))
        M.append("")
    MD_OUT.parent.mkdir(parents=True, exist_ok=True)
    MD_OUT.write_text("\n".join(M), encoding="utf-8")

    # one row per answer, for reviewing tiers in a spreadsheet
    import csv
    csv_path = MD_OUT.parent / "geography_tiers_review.csv"
    with csv_path.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["question", "answer", "tier", "points"])
        for p, a in kept:
            tiers = tiers_for(p, a)
            for c in sorted(a, key=lambda c: (tiers[c.name][1], c.name)):
                w.writerow([p.text, c.name, tiers[c.name][0], tiers[c.name][1]])
        for cp in city_kept:
            tiers = city_tiers_for(cp)
            for c in sorted(cp.answers, key=lambda c: (tiers[c.name][1], c.name)):
                w.writerow([cp.text, c.name, tiers[c.name][0], tiers[c.name][1]])

    themes = sorted({p.theme for p, _ in kept})
    print(f"countries={len(countries)} cities={len(cities)} prompts kept={len(kept)} country + "
          f"{len(city_kept)} city, dropped={len(dropped)} themes={themes + ['capital-cities', 'cities']}")
    for p, a in dropped:
        print(f"  dropped: {p.slug} ({len(a)})")


if __name__ == "__main__":
    main()
